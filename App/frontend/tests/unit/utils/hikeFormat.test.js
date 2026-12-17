import {
  EMPTY_HIKE_FORM,
  MAX_DESTINATION_LENGTH,
  MAX_PASSAGE_POINTS,
  MAX_PASSAGE_POINT_LENGTH,
  MAX_ROUTE_LENGTH,
  activeHikeStatus,
  applyPredefinedHike,
  charCount,
  formatHikeDateTime,
  formatShortHikeDateTime,
  hikeStatus,
  hutDateTimeToIso,
  isHikeFormDirty,
  isHikeOverdue,
  isoToHutDateTimeInput,
  lateLabel,
  toHikePayload,
  validateHikeForm,
} from "../../../src/utils/hikeFormat";

const FIXED_NOW = new Date("2026-11-01T06:00:00.000Z"); // 07:00 CET

const validForm = () => ({
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2026-11-01T08:00",
  expectedReturnAt: "2026-11-01T17:00",
});

describe("hikeFormat", () => {
  describe("charCount", () => {
    it("trims whitespace and counts Unicode code points", () => {
      expect(charCount(null)).toBe(0);
      expect(charCount(undefined)).toBe(0);
      expect(charCount("   ")).toBe(0);
      expect(charCount("  Monviso 🏔️  ")).toBe(10);
    });
  });

  describe("hutDateTimeToIso & isoToHutDateTimeInput", () => {
    it("converts winter hut time (CET +01:00) and summer hut time (CEST +02:00)", () => {
      expect(hutDateTimeToIso("2026-11-01T07:00")).toBe("2026-11-01T07:00:00+01:00");
      expect(hutDateTimeToIso("2026-07-15T07:00")).toBe("2026-07-15T07:00:00+02:00");
    });

    it("handles DST transition boundaries accurately", () => {
      expect(hutDateTimeToIso("2026-03-29T01:30")).toBe("2026-03-29T01:30:00+01:00");
      expect(hutDateTimeToIso("2026-03-29T03:30")).toBe("2026-03-29T03:30:00+02:00");
    });

    it("returns null for invalid or non-existent calendar date-times", () => {
      expect(hutDateTimeToIso("")).toBeNull();
      expect(hutDateTimeToIso(null)).toBeNull();
      expect(hutDateTimeToIso("2026-11-01")).toBeNull();
      expect(hutDateTimeToIso("2026-02-30T10:00")).toBeNull();
      expect(hutDateTimeToIso("2026-13-01T10:00")).toBeNull();
      expect(hutDateTimeToIso("2026-11-01T25:00")).toBeNull();
    });

    it("converts UTC ISO strings back to hut datetime-local input and formatted label", () => {
      expect(isoToHutDateTimeInput("2026-11-01T06:00:00.000Z")).toBe("2026-11-01T07:00");
      expect(isoToHutDateTimeInput("2026-07-15T05:00:00.000Z")).toBe("2026-07-15T07:00");
      expect(formatHikeDateTime("2026-11-01T06:00:00.000Z")).toBe("Sunday, 1 November 2026, 07:00");    });
  });

  describe("validateHikeForm", () => {
    it("accepts a valid hike even 1 minute before departure (no advance cutoff)", () => {
      const form = {
        ...validForm(),
        departureAt: "2026-11-01T07:01",
        expectedReturnAt: "2026-11-01T12:00",
      };
      expect(validateHikeForm(form, FIXED_NOW)).toEqual({});
    });

    it("rejects missing or whitespace-only destination, route, and times", () => {
      const errors = validateHikeForm(
        {
          destination: "   ",
          route: "\n\t",
          passagePoints: [],
          departureAt: "",
          expectedReturnAt: "",
        },
        FIXED_NOW,
      );
      expect(errors.destination).toBe("Destination is required.");
      expect(errors.route).toBe("Route description is required.");
      expect(errors.departureAt).toBe("Enter the planned departure date and time.");
      expect(errors.expectedReturnAt).toBe("Enter the expected return date and time.");
    });

    it("enforces max lengths and rejects NUL characters", () => {
      const exactForm = {
        ...validForm(),
        destination: "a".repeat(MAX_DESTINATION_LENGTH),
        route: "b".repeat(MAX_ROUTE_LENGTH),
        passagePoints: ["c".repeat(MAX_PASSAGE_POINT_LENGTH)],
      };
      expect(validateHikeForm(exactForm, FIXED_NOW)).toEqual({});

      const tooLong = validateHikeForm(
        {
          ...validForm(),
          destination: "a".repeat(MAX_DESTINATION_LENGTH + 1),
          route: "b".repeat(MAX_ROUTE_LENGTH + 1),
          passagePoints: ["c".repeat(MAX_PASSAGE_POINT_LENGTH + 1)],
        },
        FIXED_NOW,
      );
      expect(tooLong.destination).toContain(String(MAX_DESTINATION_LENGTH));
      expect(tooLong.route).toContain(String(MAX_ROUTE_LENGTH));
      expect(tooLong.passagePoints[0]).toContain(String(MAX_PASSAGE_POINT_LENGTH));

      const withNul = validateHikeForm(
        { ...validForm(), destination: "Monviso\u0000" },
        FIXED_NOW,
      );
      expect(withNul.destination).toContain("not allowed");
    });

    it("validates passage points emptiness and maximum count", () => {
      const emptyPoint = validateHikeForm(
        { ...validForm(), passagePoints: ["Valid point", "   "] },
        FIXED_NOW,
      );
      expect(emptyPoint.passagePoints).toEqual([null, "Enter the passage point or remove it."]);

      const tooManyPoints = validateHikeForm(
        {
          ...validForm(),
          passagePoints: Array.from({ length: MAX_PASSAGE_POINTS + 1 }, (_, i) => `Point ${i + 1}`),
        },
        FIXED_NOW,
      );
      expect(tooManyPoints.passagePointsList).toContain(String(MAX_PASSAGE_POINTS));
    });

    it("requires departure strictly in the future and return after departure", () => {
      const atNow = validateHikeForm(
        { ...validForm(), departureAt: "2026-11-01T07:00" },
        FIXED_NOW,
      );
      expect(atNow.departureAt).toBe("The departure must be in the future.");

      const inPast = validateHikeForm(
        { ...validForm(), departureAt: "2026-11-01T06:59" },
        FIXED_NOW,
      );
      expect(inPast.departureAt).toBe("The departure must be in the future.");

      const returnBeforeDeparture = validateHikeForm(
        {
          ...validForm(),
          departureAt: "2026-11-01T10:00",
          expectedReturnAt: "2026-11-01T10:00",
        },
        FIXED_NOW,
      );
      expect(returnBeforeDeparture.expectedReturnAt).toBe(
        "The expected return must be after the departure.",
      );
    });
  });

  describe("toHikePayload, applyPredefinedHike, isHikeFormDirty, hikeStatus", () => {
    it("trims text fields and converts times to ISO strings with offset", () => {
      expect(
        toHikePayload({
          destination: "  Monviso summit  ",
          route: "  Via Chiaretto  ",
          passagePoints: ["  Lake  ", "  Pass  "],
          departureAt: "2026-11-01T07:00",
          expectedReturnAt: "2026-11-01T17:00",
        }),
      ).toEqual({
        destination: "Monviso summit",
        route: "Via Chiaretto",
        passagePoints: ["Lake", "Pass"],
        departureAt: "2026-11-01T07:00:00+01:00",
        expectedReturnAt: "2026-11-01T17:00:00+01:00",
      });
    });

    it("copies predefined hike fields while preserving already entered times", () => {
      const current = {
        ...EMPTY_HIKE_FORM,
        departureAt: "2026-11-01T08:00",
        expectedReturnAt: "2026-11-01T16:00",
      };
      const predefined = {
        destination: "Rocciamelone",
        route: "From La Riposa",
        passagePoints: ["Ca' d'Asti"],
      };
      const updated = applyPredefinedHike(current, predefined);
      expect(updated).toEqual({
        destination: "Rocciamelone",
        route: "From La Riposa",
        passagePoints: ["Ca' d'Asti"],
        departureAt: "2026-11-01T08:00",
        expectedReturnAt: "2026-11-01T16:00",
      });
      expect(updated.passagePoints).not.toBe(predefined.passagePoints);
    });

    it("detects dirty state accurately", () => {
      expect(isHikeFormDirty(EMPTY_HIKE_FORM)).toBe(false);
      expect(isHikeFormDirty({ ...EMPTY_HIKE_FORM, destination: "   " })).toBe(false);
      expect(isHikeFormDirty({ ...EMPTY_HIKE_FORM, destination: "Monviso" })).toBe(true);
      expect(isHikeFormDirty({ ...EMPTY_HIKE_FORM, passagePoints: [""] })).toBe(true);
      expect(isHikeFormDirty({ ...EMPTY_HIKE_FORM, departureAt: "2026-11-01T08:00" })).toBe(true);
    });

    it("resolves server status, completedAt fallback, time fallback, and overdue flag", () => {
      const baseHike = {
        departureAt: "2026-11-01T08:00:00.000Z",
        expectedReturnAt: "2026-11-01T16:00:00.000Z",
      };

      expect(hikeStatus({ ...baseHike, status: "planned" })).toBe("planned");
      expect(hikeStatus({ ...baseHike, status: "in_progress" })).toBe("in_progress");
      expect(hikeStatus({ ...baseHike, status: "completed" })).toBe("completed");
      expect(hikeStatus({ ...baseHike, status: "cancelled" })).toBe("cancelled");

      expect(
        hikeStatus({ ...baseHike, completedAt: "2026-11-01T07:30:00.000Z" }),
      ).toBe("cancelled");
      expect(
        hikeStatus({ ...baseHike, completedAt: "2026-11-01T15:30:00.000Z" }),
      ).toBe("completed");
      expect(hikeStatus(baseHike, new Date("2026-11-01T07:59:00.000Z"))).toBe("planned");
      expect(hikeStatus(baseHike, new Date("2026-11-01T10:00:00.000Z"))).toBe("in_progress");

      expect(isHikeOverdue({ ...baseHike, overdue: true })).toBe(true);
      expect(isHikeOverdue({ ...baseHike, overdue: false })).toBe(false);
      expect(isHikeOverdue(baseHike)).toBe(false);
    });
  });

  describe("formatShortHikeDateTime", () => {
    it("gives a short weekday, day, month and time in hut time", () => {
      expect(formatShortHikeDateTime("2026-11-01T06:00:00.000Z")).toBe("Sun 1 Nov, 07:00");
    });
  });

  describe("activeHikeStatus", () => {
    it("is in progress when the hike is not overdue", () => {
      expect(activeHikeStatus({ overdue: false, missing: false })).toBe("in-progress");
    });

    it("is late when the hike is overdue", () => {
      expect(activeHikeStatus({ overdue: true, missing: false })).toBe("late");
    });

    it("is missing when the server says so, even though the hike is also overdue", () => {
      expect(activeHikeStatus({ overdue: true, missing: true })).toBe("missing");
    });
  });

  describe("lateLabel", () => {
    const EXPECTED_RETURN = "2026-11-01T16:00:00.000Z";
    const minutesAfterReturn = (minutes) =>
      new Date(new Date(EXPECTED_RETURN).getTime() + minutes * 60000);
    const late = { expectedReturnAt: EXPECTED_RETURN, overdue: true, missing: false };
    const missing = { ...late, missing: true };

    afterEach(() => {
      vi.useRealTimers();
    });

    it("gives the minutes alone under one hour", () => {
      expect(lateLabel(late, minutesAfterReturn(50))).toBe("50 min");
    });

    it("gives the hours alone on a whole hour", () => {
      expect(lateLabel(late, minutesAfterReturn(60))).toBe("1 h");
    });

    it("says less than 1 minute at the exact expected return", () => {
      expect(lateLabel(late, minutesAfterReturn(0))).toBe("less than 1 min");
    });

    it("never goes below zero when the browser clock is behind the server", () => {
      expect(lateLabel(late, minutesAfterReturn(-5))).toBe("less than 1 min");
    });

    it("stays under the missing threshold for a hike that is only late", () => {
      expect(lateLabel(late, minutesAfterReturn(130))).toBe("1 h 59 min");
    });

    it("is at least the missing threshold for a missing hike", () => {
      expect(lateLabel(missing, minutesAfterReturn(100))).toBe("2 h");
    });

    it("gives one day and the hours after 24 hours", () => {
      expect(lateLabel(missing, minutesAfterReturn(27 * 60 + 15))).toBe("1 day 3 h");
    });

    it("gives the days alone, in the plural, on whole days", () => {
      expect(lateLabel(missing, minutesAfterReturn(2 * 24 * 60))).toBe("2 days");
    });

    it("measures the delay from the current time by default", () => {
      vi.useFakeTimers();
      vi.setSystemTime(minutesAfterReturn(95));

      expect(lateLabel(late)).toBe("1 h 35 min");
    });
  });
});
