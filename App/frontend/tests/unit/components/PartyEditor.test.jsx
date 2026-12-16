import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PartyEditor from "../../../src/components/hike/PartyEditor";
import { EMPTY_PARTY } from "../../../src/utils/partyFormat";

function StatefulPartyEditor({ initial = EMPTY_PARTY, errors = {}, onBlur = vi.fn(), disabled = false, formError }) {
  const [party, setParty] = useState(initial);
  return (
    <PartyEditor
      party={party}
      onChange={setParty}
      errors={errors}
      onBlur={onBlur}
      disabled={disabled}
      formError={formError}
    />
  );
}

describe("PartyEditor", () => {
  it("increments, decrements, and clears party size with stepper and 'Don't say'", async () => {
    const user = userEvent.setup();
    render(<StatefulPartyEditor />);

    const sizeInput = screen.getByLabelText(/how many people are going/i);
    const lessBtn = screen.getByRole("button", { name: "One person less" });
    const moreBtn = screen.getByRole("button", { name: "One person more" });

    expect(sizeInput).toHaveValue("");
    expect(lessBtn).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Don't say" })).toBeNull();
    expect(screen.getByRole("button", { name: /add a member/i })).toBeDisabled();
    expect(
      screen.getByText("Enter how many people are going to add the members you know."),
    ).toBeInTheDocument();

    // First "+" sets size to 1 (solo)
    await user.click(moreBtn);
    expect(sizeInput).toHaveValue("1");
    expect(lessBtn).toBeDisabled();
    expect(
      screen.getByText("You are going alone: there are no other members to add."),
    ).toBeInTheDocument();

    // Second "+" sets size to 2 (1 member allowed)
    await user.click(moreBtn);
    expect(sizeInput).toHaveValue("2");
    expect(lessBtn).toBeEnabled();
    expect(screen.getByRole("button", { name: /add a member\s*\(1 more\)/i })).toBeEnabled();

    // Decrement back to 1
    await user.click(lessBtn);
    expect(sizeInput).toHaveValue("1");

    // "Don't say" clears size and returns focus to the input
    await user.click(screen.getByRole("button", { name: "Don't say" }));
    expect(sizeInput).toHaveValue("");
    expect(sizeInput).toHaveFocus();
  });

  it("adds members, focuses first name, enforces limit, and manages focus on removal", async () => {
    const user = userEvent.setup();
    render(<StatefulPartyEditor initial={{ partySize: "3", members: [] }} />);

    const addButton = screen.getByRole("button", { name: /add a member\s*\(2 more\)/i });
    await user.click(addButton);

    const firstNames = screen.getAllByLabelText("First name *");
    expect(firstNames).toHaveLength(1);
    expect(firstNames[0]).toHaveFocus();
    await user.type(firstNames[0], "Marco");
    await user.type(screen.getAllByLabelText("Last name *")[0], "Neri");

    // Add second member -> reaches 2 of 2 limit
    await user.click(screen.getByRole("button", { name: /add a member\s*\(1 more\)/i }));
    expect(screen.getAllByLabelText("First name *")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /add a member/i })).toBeDisabled();
    expect(screen.getByText("You have listed everybody in the party.")).toBeInTheDocument();

    // Remove named first member -> focus moves to remaining member's first name
    await user.click(screen.getByRole("button", { name: "Remove Marco Neri" }));
    const remainingFirstName = screen.getByLabelText("First name *");
    expect(remainingFirstName).toHaveFocus();

    // Remove last member -> focus returns to "Add a member"
    await user.click(screen.getByRole("button", { name: "Remove member 1" }));
    expect(screen.getByRole("button", { name: /add a member/i })).toHaveFocus();
  });

  it("displays field and form-level error messages", () => {
    render(
      <PartyEditor
        party={{
          partySize: "2",
          members: [{ key: "m1", firstName: "", lastName: "Neri", phone: "abc" }],
        }}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        errors={{
          partyLimit: "Too many members.",
          members: {
            m1: {
              firstName: "Enter the first name.",
              phone: "The phone number can only contain digits.",
            },
          },
        }}
        formError="Server rejected party."
      />,
    );

    expect(screen.getByText("Too many members.")).toBeInTheDocument();
    expect(screen.getByText("Enter the first name.")).toBeInTheDocument();
    expect(screen.getByText("The phone number can only contain digits.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Server rejected party.");
  });
});