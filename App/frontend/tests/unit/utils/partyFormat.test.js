import {
  EMPTY_PARTY,
  MAX_MEMBER_NAME_LENGTH,
  MAX_MEMBER_PHONE_LENGTH,
  MAX_PARTY_SIZE,
  canEditParty,
  describeParty,
  hasPartyErrors,
  isPartyDirty,
  memberLimit,
  newMember,
  parsePartySize,
  partyFromHike,
  samePartyPayload,
  toPartyPayload,
  toRegisterPartyPayload,
  validateParty,
} from "../../../src/utils/partyFormat";

describe("partyFormat", () => {
  describe("parsePartySize & memberLimit", () => {
    it("returns null for empty or whitespace-only values", () => {
      expect(parsePartySize("")).toBeNull();
      expect(parsePartySize("   ")).toBeNull();
      expect(parsePartySize(null)).toBeNull();
      expect(parsePartySize(undefined)).toBeNull();
      expect(memberLimit("")).toBeNull();
    });

    it("parses valid positive integers up to MAX_PARTY_SIZE and computes memberLimit", () => {
      expect(parsePartySize("1")).toBe(1);
      expect(memberLimit("1")).toBe(0);

      expect(parsePartySize(" 4 ")).toBe(4);
      expect(memberLimit("4")).toBe(3);

      expect(parsePartySize(String(MAX_PARTY_SIZE))).toBe(MAX_PARTY_SIZE);
      expect(memberLimit(MAX_PARTY_SIZE)).toBe(MAX_PARTY_SIZE - 1);
    });

    it("returns NaN for zero, negative, decimal, non-numeric, or overflowing values", () => {
      for (const bad of ["0", "-2", "2.5", "abc", "1e2", String(MAX_PARTY_SIZE + 1)]) {
        expect(Number.isNaN(parsePartySize(bad))).toBe(true);
        expect(memberLimit(bad)).toBeNull();
      }
    });
  });

  describe("newMember & partyFromHike", () => {
    it("creates empty members with unique keys", () => {
      const a = newMember();
      const b = newMember();
      expect(a).toEqual({ key: expect.any(String), firstName: "", lastName: "", phone: "" });
      expect(a.key).not.toBe(b.key);
    });

    it("maps a saved hike into editable form state", () => {
      expect(partyFromHike({ partySize: null, partyMembers: [] })).toEqual({
        partySize: "",
        members: [],
      });

      const form = partyFromHike({
        partySize: 3,
        partyMembers: [
          { id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" },
          { id: 6, firstName: "Sara", lastName: "Rossi", phone: null },
        ],
      });
      expect(form.partySize).toBe("3");
      expect(form.members).toEqual([
        { key: expect.any(String), firstName: "Marco", lastName: "Neri", phone: "3337654321" },
        { key: expect.any(String), firstName: "Sara", lastName: "Rossi", phone: "" },
      ]);
    });
  });

  describe("validateParty & hasPartyErrors", () => {
    it("accepts an empty party, a solo hiker, and a partial or full party", () => {
      expect(hasPartyErrors(validateParty(EMPTY_PARTY))).toBe(false);
      expect(hasPartyErrors(validateParty({ partySize: "1", members: [] }))).toBe(false);
      expect(
        hasPartyErrors(
          validateParty({
            partySize: "4",
            members: [
              { key: "m1", firstName: "Marco", lastName: "Neri", phone: "3337654321" },
              { key: "m2", firstName: "Sara", lastName: "Rossi", phone: "" },
            ],
          }),
        ),
      ).toBe(false);
    });

    it("rejects invalid partySize values", () => {
      const errors = validateParty({ partySize: "0", members: [] });
      expect(hasPartyErrors(errors)).toBe(true);
      expect(errors.partySize).toMatch(/whole number, at least 1/i);
    });

    it("rejects members when partySize is missing", () => {
      const errors = validateParty({
        partySize: "",
        members: [{ key: "m1", firstName: "Marco", lastName: "Neri", phone: "" }],
      });
      expect(errors.partyLimit).toMatch(/enter how many people are going/i);
    });

    it("rejects more members than partySize - 1, with distinct messages for solo vs group", () => {
      const soloErrors = validateParty({
        partySize: "1",
        members: [{ key: "m1", firstName: "Marco", lastName: "Neri", phone: "" }],
      });
      expect(soloErrors.partyLimit).toMatch(/going alone/i);

      const twoErrors = validateParty({
        partySize: "2",
        members: [
          { key: "m1", firstName: "Marco", lastName: "Neri", phone: "" },
          { key: "m2", firstName: "Sara", lastName: "Rossi", phone: "" },
        ],
      });
      expect(twoErrors.partyLimit).toMatch(/at most 1 member\b/i);

      const threeErrors = validateParty({
        partySize: "3",
        members: [
          { key: "m1", firstName: "Marco", lastName: "Neri", phone: "" },
          { key: "m2", firstName: "Sara", lastName: "Rossi", phone: "" },
          { key: "m3", firstName: "Luca", lastName: "Bianchi", phone: "" },
        ],
      });
      expect(threeErrors.partyLimit).toMatch(/at most 2 members\b/i);
    });

    it("validates member names (required, max 100 chars, no NUL) and phone (digits only, max 10)", () => {
      const validBoundary = validateParty({
        partySize: "2",
        members: [
          {
            key: "m1",
            firstName: "a".repeat(MAX_MEMBER_NAME_LENGTH),
            lastName: "b".repeat(MAX_MEMBER_NAME_LENGTH),
            phone: "1".repeat(MAX_MEMBER_PHONE_LENGTH),
          },
        ],
      });
      expect(hasPartyErrors(validBoundary)).toBe(false);

      const invalid = validateParty({
        partySize: "3",
        members: [
          { key: "m1", firstName: "   ", lastName: "Neri\u0000", phone: "+39333" },
          {
            key: "m2",
            firstName: "a".repeat(MAX_MEMBER_NAME_LENGTH + 1),
            lastName: "",
            phone: "1".repeat(MAX_MEMBER_PHONE_LENGTH + 1),
          },
        ],
      });
      expect(invalid.members.m1.firstName).toMatch(/enter the first name/i);
      expect(invalid.members.m1.lastName).toMatch(/not allowed/i);
      expect(invalid.members.m1.phone).toMatch(/only contain digits/i);
      expect(invalid.members.m2.firstName).toMatch(/at most 100 characters/i);
      expect(invalid.members.m2.lastName).toMatch(/enter the last name/i);
      expect(invalid.members.m2.phone).toMatch(/at most 10 digits/i);
    });
  });

  describe("payload helpers, dirty & equality checks", () => {
    it("builds normalized PUT and POST payloads", () => {
      expect(toPartyPayload(EMPTY_PARTY)).toEqual({ partySize: null, partyMembers: [] });
      expect(toRegisterPartyPayload(EMPTY_PARTY)).toEqual({});

      const state = {
        partySize: " 3 ",
        members: [{ key: "m1", firstName: " Marco ", lastName: " Neri ", phone: "  " }],
      };
      const expected = {
        partySize: 3,
        partyMembers: [{ firstName: "Marco", lastName: "Neri", phone: null }],
      };
      expect(toPartyPayload(state)).toEqual(expected);
      expect(toRegisterPartyPayload(state)).toEqual(expected);
    });

    it("detects dirty party state and compares payloads ignoring keys and outer spaces", () => {
      expect(isPartyDirty(EMPTY_PARTY)).toBe(false);
      expect(isPartyDirty({ partySize: "   ", members: [] })).toBe(false);
      expect(isPartyDirty({ partySize: "2", members: [] })).toBe(true);

      const a = {
        partySize: "2",
        members: [{ key: "member-1", firstName: "Marco", lastName: "Neri", phone: "" }],
      };
      const b = {
        partySize: " 2 ",
        members: [{ key: "member-99", firstName: " Marco ", lastName: " Neri ", phone: "   " }],
      };
      expect(samePartyPayload(a, b)).toBe(true);
      expect(samePartyPayload(a, { ...b, partySize: "3" })).toBe(false);
    });
  });

  describe("describeParty & canEditParty", () => {
    it("computes named members and people without details", () => {
      expect(describeParty({ partySize: "", members: [] })).toEqual({
        size: null,
        members: [],
        withoutDetails: 0,
      });

      expect(
        describeParty({
          partySize: 4,
          members: [
            { firstName: "Marco", lastName: "Neri", phone: "3337654321" },
            { firstName: "", lastName: "", phone: "" },
          ],
        }),
      ).toEqual({
        size: 4,
        members: [{ name: "Marco Neri", phone: "3337654321" }],
        withoutDetails: 2,
      });
    });

    it("allows editing only when hike is not completed and departure is in the future", () => {
      const now = new Date("2026-11-01T06:00:00.000Z");
      expect(
        canEditParty({ departureAt: "2026-11-01T06:00:01.000Z", completedAt: null }, now),
      ).toBe(true);
      expect(
        canEditParty({ departureAt: "2026-11-01T06:00:00.000Z", completedAt: null }, now),
      ).toBe(false);
      expect(
        canEditParty(
          { departureAt: "2026-11-01T08:00:00.000Z", completedAt: "2026-11-01T05:30:00.000Z" },
          now,
        ),
      ).toBe(false);
    });
  });
});