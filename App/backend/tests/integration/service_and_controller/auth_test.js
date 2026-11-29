import { after, afterEach, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import authRepository from "../../../src/database/auth.repository.js";
import { hashPassword, verifyPassword } from "../../../src/utils/cryptoUtils.js";

const originalJwtSecret = process.env.JWT_SECRET;
const originalNodeEnv = process.env.NODE_ENV;
const testJwtSecret = "auth-integration-test-secret";
const server = app.listen(0, "127.0.0.1");
let baseUrl;
let storedUsers;
let nextUserId;

function mockAuthRepository() {
  storedUsers = new Map();
  nextUserId = 1;

  mock.method(authRepository, "findUserByEmail", async (email) => [...storedUsers.values()].find((user) => user.email === email) ?? null);
  // Same shapes as the real repository: findUserById returns the public profile, never hash or salt
  mock.method(authRepository, "findUserById", async (id) => {
    const storedUser = storedUsers.get(id);
    if (!storedUser) return null;
    const { password_hash, salt, ...profile } = storedUser;
    return { ...profile, mustChangePassword: false };
  });
  mock.method(authRepository, "createUser", async ({
    email, hash, salt, firstName, lastName, phone, emergencyContactName, emergencyContactPhone, notes, role,
  }) => {
    const user = {
      id: nextUserId++,
      email,
      firstName,
      lastName,
      phone: phone || null,
      emergencyContactName: emergencyContactName || null,
      emergencyContactPhone: emergencyContactPhone || null,
      notes: notes || null,
      role,
    };
    storedUsers.set(user.id, { ...user, password_hash: hash, salt });
    return user;
  });
}

before(async () => {
  process.env.JWT_SECRET = testJwtSecret;
  process.env.NODE_ENV = "test";
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
});

afterEach(() => {
  mock.reset();
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  });

  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }

  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
});

const createTestEmail = () => `auth-controller-integration-${randomUUID()}@example.com`;

const validRegistration = (email) => ({ email, password: "password123", firstName: "Ada", lastName: "Lovelace" });

// Public profile fields of a hiker registered with validRegistration
const emptyOptionalFields = { phone: null, emergencyContactName: null, emergencyContactPhone: null, notes: null };

async function sendRequest(path, { method = "GET", body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;

  return fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function registerTestUser(email) {
  return sendRequest("/register", { method: "POST", body: validRegistration(email) });
}

async function loginTestUser(email) {
  return sendRequest("/login", { method: "POST", body: { email, password: "password123" } });
}

function getTokenCookie(response) {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie);
  const token = setCookie.match(/(?:^|,\s*)token=([^;]+)/)?.[1];
  assert.ok(token);
  return { setCookie, token, cookie: `token=${token}` };
}

void describe("auth controller and service integration", () => {
  void describe("register", () => {
    // Verifies successful registration returns HTTP 201 and passes a verifiable password hash to the mocked repository.
    void it("returns 201 with the user when registration succeeds", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const response = await registerTestUser(email);
      const user = await response.json();
      const storedUser = [...storedUsers.values()].find((user) => user.email === email);

      assert.equal(response.status, 201);
      assert.deepEqual(user, { id: storedUser.id, email, firstName: "Ada", lastName: "Lovelace", ...emptyOptionalFields, role: "hiker" });
      assert.equal(verifyPassword("password123", storedUser.salt, storedUser.password_hash), true);
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 1);
      assert.equal(authRepository.createUser.mock.callCount(), 1);
      assert.equal(Object.hasOwn(user, "password_hash"), false);
      assert.equal(Object.hasOwn(user, "salt"), false);
    });

    // Verifies the optional emergency contact and notes reach the repository trimmed and come back in the response.
    void it("returns the emergency contact and notes when they are provided", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const response = await sendRequest("/register", {
        method: "POST",
        body: {
          ...validRegistration(email),
          emergencyContactName: " Marco Neri ",
          emergencyContactPhone: " 3337654321 ",
          notes: " Arriving by bike ",
        },
      });
      const user = await response.json();

      assert.equal(response.status, 201);
      assert.equal(user.emergencyContactName, "Marco Neri");
      assert.equal(user.emergencyContactPhone, "3337654321");
      assert.equal(user.notes, "Arriving by bike");
      const repositoryInput = authRepository.createUser.mock.calls[0].arguments[0];
      assert.equal(repositoryInput.emergencyContactName, "Marco Neri");
      assert.equal(repositoryInput.emergencyContactPhone, "3337654321");
      assert.equal(repositoryInput.notes, "Arriving by bike");
    });

    // Verifies missing and empty request bodies return a client error without calling the service or repository.
    void it("rejects missing and empty request bodies", async () => {
      mockAuthRepository();

      for (const body of [undefined, {}, []]) {
        const response = await sendRequest("/register", { method: "POST", body });
        const error = await response.json();

        assert.equal(response.status, 400);
        assert.equal(error.error, "INVALID_INPUT");
        assert.equal(error.message, "Request body is missing or empty.");
      }

      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
      assert.equal(authRepository.createUser.mock.callCount(), 0);
    });

    // Verifies registration validation errors from the service reach the HTTP response without repository calls.
    void it("returns client errors for invalid registration fields", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const invalidCases = [
        { input: { email: "not-an-email" }, code: "INVALID_INPUT", message: "Invalid email format." },
        { input: { password: "short7" }, code: "INVALID_INPUT", message: "Password must be at least 8 characters long." },
        { input: { firstName: "   " }, code: "INVALID_INPUT", message: "First name is required." },
        { input: { lastName: "   " }, code: "INVALID_INPUT", message: "Last name is required." },
        { input: { phone: "123-456" }, code: "INVALID_INPUT", message: "Phone number must contain only digits and be at most 10 characters long." },
        { input: { emergencyContactName: "Marco Neri" }, code: "INVALID_INPUT", message: "Emergency contact name and phone must be provided together." },
        { input: { emergencyContactPhone: "3337654321" }, code: "INVALID_INPUT", message: "Emergency contact name and phone must be provided together." },
        { input: { emergencyContactName: "A".repeat(101), emergencyContactPhone: "3337654321" }, code: "INVALID_INPUT", message: "Emergency contact name must be at most 100 characters long." },
        { input: { emergencyContactName: "Marco Neri", emergencyContactPhone: "333-765" }, code: "INVALID_INPUT", message: "Phone number must contain only digits and be at most 10 characters long." },
        { input: { notes: "N".repeat(1001) }, code: "INVALID_INPUT", message: "Notes must be at most 1000 characters long." },
        { input: { notes: 42 }, code: "INVALID_INPUT", message: "Notes must be a string." },
      ];

      for (const { input, code, message } of invalidCases) {
        const response = await sendRequest("/register", { method: "POST", body: { ...validRegistration(email), ...input } });
        const error = await response.json();

        assert.equal(response.status, 400);
        assert.equal(error.error, code);
        assert.equal(error.message, message);
      }

      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
      assert.equal(authRepository.createUser.mock.callCount(), 0);
    });

    // Verifies the service rejects an email already returned by the mocked repository with HTTP 409.
    void it("rejects registration when the normalized email already exists", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const firstResponse = await registerTestUser(email);
      assert.equal(firstResponse.status, 201);

      const response = await sendRequest("/register", { method: "POST", body: { ...validRegistration(email), email: ` ${email.toUpperCase()} ` } });
      const error = await response.json();

      assert.equal(response.status, 409);
      assert.equal(error.error, "EMAIL_ALREADY_USED");
      assert.equal(error.message, "An account with this email already exists.");
      assert.equal(authRepository.createUser.mock.callCount(), 1);
    });
  });

  void describe("login", () => {
    // Verifies successful login returns HTTP 200 and sets a cookie whose token holds only id and role.
    void it("returns the user and a valid authentication cookie on success", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const registrationResponse = await registerTestUser(email);
      assert.equal(registrationResponse.status, 201);

      const response = await loginTestUser(` ${email.toUpperCase()} `);
      const user = await response.json();
      const { setCookie, token } = getTokenCookie(response);
      const tokenPayload = jwt.verify(token, testJwtSecret);

      assert.equal(response.status, 200);
      assert.deepEqual(user, { id: tokenPayload.id, email, firstName: "Ada", lastName: "Lovelace", role: "hiker", mustChangePassword: false });
      const { iat, exp, ...claims } = tokenPayload;
      assert.deepEqual(claims, { id: user.id, role: "hiker" });
      assert.ok(exp > iat);
      assert.equal(Object.hasOwn(user, "salt"), false);
      assert.equal(Object.hasOwn(user, "password_hash"), false);
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 2);
    });

    // Verifies missing or empty request bodies return a client error without calling the service or repository.
    void it("rejects missing and empty request bodies", async () => {
      mockAuthRepository();

      for (const body of [undefined, {}, []]) {
        const response = await sendRequest("/login", { method: "POST", body });
        const error = await response.json();

        assert.equal(response.status, 400);
        assert.equal(error.error, "INVALID_INPUT");
        assert.equal(error.message, "Request body is missing or empty.");
      }

      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
    });

    // Verifies invalid credentials are returned as client errors by the service and error handler.
    void it("rejects missing credentials with a client error", async () => {
      mockAuthRepository();
      const response = await sendRequest("/login", { method: "POST", body: { email: "hiker@example.com" } });
      const error = await response.json();

      assert.equal(response.status, 400);
      assert.equal(error.error, "INVALID_INPUT");
      assert.equal(error.message, "Email and password are required.");
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
    });

    // Verifies nonexistent users and incorrect passwords produce the same unauthorized response.
    void it("rejects nonexistent users and incorrect passwords", async () => {
      mockAuthRepository();
      const email = createTestEmail();

      const nonexistentResponse = await loginTestUser(email);
      const nonexistentError = await nonexistentResponse.json();
      assert.equal(nonexistentResponse.status, 401);
      assert.equal(nonexistentError.error, "INVALID_CREDENTIALS");
      assert.equal(nonexistentError.message, "Invalid email or password.");

      const { hash, salt } = hashPassword("password123");
      storedUsers.set(1, { id: 1, email, firstName: "Ada", lastName: "Lovelace", phone: null, role: "hiker", password_hash: hash, salt });
      const incorrectPasswordResponse = await sendRequest("/login", { method: "POST", body: { email, password: "incorrect-password" } });
      const incorrectPasswordError = await incorrectPasswordResponse.json();
      assert.equal(incorrectPasswordResponse.status, 401);
      assert.equal(incorrectPasswordError.error, "INVALID_CREDENTIALS");
      assert.equal(incorrectPasswordError.message, "Invalid email or password.");
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 2);
    });
  });

  void describe("me", () => {
    // Verifies /me reads the full public profile from the repository, using the id in the token.
    void it("returns the authenticated user's public fields", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const registrationResponse = await registerTestUser(email);
      assert.equal(registrationResponse.status, 201);
      const loginResponse = await loginTestUser(email);
      assert.equal(loginResponse.status, 200);
      const { cookie } = getTokenCookie(loginResponse);

      const response = await sendRequest("/me", { cookie });
      const user = await response.json();

      assert.equal(response.status, 200);
      const storedUserId = [...storedUsers.values()].find((storedUser) => storedUser.email === email).id;
      assert.deepEqual(user, {
        id: storedUserId,
        email,
        firstName: "Ada",
        lastName: "Lovelace",
        ...emptyOptionalFields,
        role: "hiker",
        mustChangePassword: false,
      });
      assert.deepEqual(authRepository.findUserById.mock.calls.at(-1).arguments, [storedUserId]);
      assert.equal(Object.hasOwn(user, "salt"), false);
      assert.equal(Object.hasOwn(user, "password_hash"), false);
    });

    // Verifies unauthenticated requests are rejected by the authentication middleware.
    void it("rejects requests without an authentication cookie", async () => {
      mockAuthRepository();
      const response = await sendRequest("/me");
      const error = await response.json();

      assert.equal(response.status, 401);
      assert.equal(error.error, "NOT_AUTHENTICATED");
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
    });
  });

  void describe("logout", () => {
    // Verifies logout clears the authentication cookie and returns HTTP 204.
    void it("clears the authentication cookie on success", async () => {
      mockAuthRepository();
      const email = createTestEmail();
      const registrationResponse = await registerTestUser(email);
      assert.equal(registrationResponse.status, 201);
      const loginResponse = await loginTestUser(email);
      assert.equal(loginResponse.status, 200);
      const { cookie } = getTokenCookie(loginResponse);

      const response = await sendRequest("/logout", { method: "POST", cookie });
      const setCookie = response.headers.get("set-cookie");

      assert.equal(response.status, 204);
      assert.match(setCookie, /token=;/);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);
    });

    // Verifies unauthenticated logout requests are rejected by the authentication middleware.
    void it("rejects requests without an authentication cookie", async () => {
      mockAuthRepository();
      const response = await sendRequest("/logout", { method: "POST" });
      const error = await response.json();

      assert.equal(response.status, 401);
      assert.equal(error.error, "NOT_AUTHENTICATED");
      assert.equal(authRepository.findUserByEmail.mock.callCount(), 0);
    });
  });
});
