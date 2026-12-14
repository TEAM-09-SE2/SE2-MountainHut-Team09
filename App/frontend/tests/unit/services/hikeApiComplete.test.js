import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { completeHike } from "../../../src/services/hikeApi";

const answer = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe("completeHike (MH-22)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("sends the hike id in the path, with the session cookie and no body", async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { id: 42, status: "cancelled" }));

    await completeHike(42);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_ORIGIN}/api/v1/hikes/42/complete`);
    expect(options).toEqual({ method: "POST", credentials: "include" });
    expect(options.body).toBeUndefined();
  });

  it.each([
    { status: 409, error: "HIKE_ALREADY_COMPLETED", message: "The hike is already completed." },
    { status: 404, error: "HIKE_NOT_FOUND", message: "Hike not found." },
    { status: 403, error: "PASSWORD_CHANGE_REQUIRED", message: "Change your password first." },
    { status: 401, error: "NOT_AUTHENTICATED", message: "Not logged in." },
  ])("rejects with the status and code of a $status $error answer", async ({ status, error, message }) => {
    fetchMock.mockResolvedValueOnce(answer(status, { error, message }));

    await expect(completeHike(7)).rejects.toMatchObject({ status, code: error, message });
  });

  it("lets a network failure through without a status, so the page can tell it apart", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const error = await completeHike(7).catch((err) => err);

    expect(error).toBeInstanceOf(TypeError);
    expect(error.status).toBeUndefined();
  });
});
