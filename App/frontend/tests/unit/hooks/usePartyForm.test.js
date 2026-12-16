import { act, renderHook } from "@testing-library/react";
import usePartyForm, { PARTY_SIZE_ID, memberFieldId } from "../../../src/hooks/usePartyForm";

describe("usePartyForm", () => {
  it("shows partyLimit immediately while hiding untouched field errors until blur or revealAll", () => {
    const { result } = renderHook(() =>
      usePartyForm({
        partySize: "1",
        members: [{ key: "m1", firstName: "", lastName: "Neri", phone: "abc" }],
      }),
    );

    // partyLimit is immediately visible; untouched fields are hidden
    expect(result.current.visibleErrors.partyLimit).toMatch(/going alone/i);
    expect(result.current.visibleErrors.members.m1).toEqual({});

    // Touching a field reveals its error
    act(() => {
      result.current.touch(memberFieldId("m1", "firstName"));
    });
    expect(result.current.visibleErrors.members.m1.firstName).toMatch(/enter the first name/i);
    expect(result.current.visibleErrors.members.m1.phone).toBeUndefined();
  });

  it("revealAll marks all fields touched and returns the first invalid field id in order", () => {
    const { result } = renderHook(() =>
      usePartyForm({
        partySize: "0",
        members: [{ key: "m1", firstName: "", lastName: "", phone: "" }],
      }),
    );

    let firstWrong;
    act(() => {
      firstWrong = result.current.revealAll();
    });
    expect(firstWrong).toBe(PARTY_SIZE_ID);
    expect(result.current.visibleErrors.partySize).toMatch(/whole number/i);

    // Fix partySize -> firstWrong moves to first invalid member field
    act(() => {
      result.current.setParty({
        partySize: "2",
        members: [{ key: "m1", firstName: "Marco", lastName: "", phone: "" }],
      });
    });
    act(() => {
      firstWrong = result.current.revealAll();
    });
    expect(firstWrong).toBe(memberFieldId("m1", "lastName"));

    // Fix member -> revealAll returns null
    act(() => {
      result.current.setParty({
        partySize: "2",
        members: [{ key: "m1", firstName: "Marco", lastName: "Neri", phone: "" }],
      });
    });
    act(() => {
      firstWrong = result.current.revealAll();
    });
    expect(firstWrong).toBeNull();
  });

  it("reset replaces party state and clears touched flags", () => {
    const { result } = renderHook(() => usePartyForm());

    act(() => {
      result.current.setParty({ partySize: "0", members: [] });
      result.current.touch(PARTY_SIZE_ID);
    });
    expect(result.current.visibleErrors.partySize).toBeDefined();

    act(() => {
      result.current.reset();
    });
    expect(result.current.party).toEqual({ partySize: "", members: [] });
    expect(result.current.visibleErrors.partySize).toBeUndefined();
  });
});