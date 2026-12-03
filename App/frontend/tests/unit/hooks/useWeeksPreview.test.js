import { act, renderHook, waitFor } from "@testing-library/react";
import { useWeeksPreview } from "../../../src/hooks/useWeeksPreview";
import { getSlotsByDate } from "../../../src/api";
import { weekDays } from "../../../src/utils/weeks";

vi.mock("../../../src/api", () => ({
  getSlotsByDate: vi.fn(),
  getReservationsByDate: vi.fn(),
}));

//A promise resolved by the test, to control when an answer arrives
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("useWeeksPreview", () => {
  //Choosing weeks quickly: only the answer of the last choice is shown, even if an older one arrives later
  it("ignores the answers and failures of older requests", async () => {
    const slowAnswer = deferred();
    const slowFailure = deferred();
    getSlotsByDate.mockImplementation(async (date) => {
      if (weekDays("2026-12-14").includes(date)) await slowAnswer.promise;
      if (weekDays("2026-12-21").includes(date)) {
        await slowFailure.promise;
        throw new Error("offline");
      }
      return [];
    });
    const { result, rerender } = renderHook(({ mondays }) => useWeeksPreview(mondays, true), {
      initialProps: { mondays: ["2026-12-14"] },
    });

    rerender({ mondays: ["2026-12-21"] });
    rerender({ mondays: ["2026-12-28"] });
    await waitFor(() => expect(result.current[0].state).toBe("success"));
    await act(async () => {
      slowAnswer.resolve();
      slowFailure.resolve();
    });

    expect(result.current[0].state).toBe("success");
    expect(result.current[0].weeks.map(({ monday }) => monday)).toEqual(["2026-12-28"]);
  });
});
