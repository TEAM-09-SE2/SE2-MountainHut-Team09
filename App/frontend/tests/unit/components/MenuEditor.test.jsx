import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MenuEditor from "../../../src/components/menu/MenuEditor";

function renderEditor(initialValue, props = {}) {
  function Editor() {
    const [value, setValue] = useState(initialValue);
    return (
      <>
        <label htmlFor="menu">Menu text</label>
        <MenuEditor id="menu" value={value} onChange={setValue} {...props} />
      </>
    );
  }
  render(<Editor />);
  return screen.getByRole("textbox", { name: "Menu text" });
}

describe("MenuEditor", () => {
  it("applies and removes bold using the toolbar", async () => {
    const user = userEvent.setup();
    const editor = renderEditor("Soup of the day");
    editor.focus();
    editor.setSelectionRange(0, 4);

    await user.click(screen.getByRole("button", { name: "Bold" }));
    expect(editor).toHaveValue("**Soup** of the day");
    expect(editor).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Bold" }));
    expect(editor).toHaveValue("Soup of the day");
  });

  it.each([["Ctrl", { ctrlKey: true }], ["Cmd", { metaKey: true }]])(
    "toggles italic using %s+I",
    (_key, modifier) => {
      const editor = renderEditor("Soup");
      editor.setSelectionRange(0, 4);

      fireEvent.keyDown(editor, { key: "i", ...modifier });
      expect(editor).toHaveValue("*Soup*");
      fireEvent.keyDown(editor, { key: "i", ...modifier });
      expect(editor).toHaveValue("Soup");
    },
  );

  it("formats selected lines and continues or ends a nested list with Enter", async () => {
    const user = userEvent.setup();
    const editor = renderEditor("Soup\nBread");
    editor.setSelectionRange(0, editor.value.length);

    await user.click(screen.getByRole("button", { name: "List item" }));
    expect(editor).toHaveValue("- Soup\n- Bread");

    await user.click(screen.getByRole("button", { name: "Sub-item" }));
    expect(editor).toHaveValue("- Soup\n  - Bread");
    await user.keyboard("{Enter}");
    expect(editor).toHaveValue("- Soup\n  - Bread\n  - ");
    await user.keyboard("{Enter}");
    expect(editor).toHaveValue("- Soup\n  - Bread\n");
  });

  it("keeps text selectable and disables formatting in read-only mode", async () => {
    const user = userEvent.setup();
    const editor = renderEditor("Soup", { readOnly: true });

    await user.type(editor, " and bread");
    expect(editor).toHaveValue("Soup");
    expect(editor).toHaveAttribute("readonly");
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
  });
});
