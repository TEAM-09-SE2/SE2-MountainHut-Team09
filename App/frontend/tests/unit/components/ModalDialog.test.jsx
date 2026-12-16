import { fireEvent, render, screen } from "@testing-library/react";
import ModalDialog from "../../../src/components/common/ModalDialog";

//The app is mounted in #root: the dialog is a portal outside it and makes it inert
let appRoot;

function renderDialog(props = {}) {
  const onClose = vi.fn();
  const view = render(
    <ModalDialog labelledBy="dialog-title" onClose={onClose} {...props}>
      <h2 id="dialog-title">Dialog title</h2>
      <button type="button">Inside</button>
    </ModalDialog>,
    { container: appRoot },
  );
  return { ...view, onClose, dialog: screen.getByRole(props.role ?? "dialog") };
}

const outside = (dialog) => dialog.parentElement;

beforeEach(() => {
  appRoot = document.createElement("div");
  appRoot.id = "root";
  document.body.appendChild(appRoot);
});

afterEach(() => {
  appRoot.remove();
});

describe("ModalDialog – closeOnOutsideClick (MH-24)", () => {
  it("closes on a click outside by default", () => {
    const { onClose, dialog } = renderDialog();

    fireEvent.mouseDown(outside(dialog));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores a click outside when closeOnOutsideClick is false", () => {
    const { onClose, dialog } = renderDialog({ closeOnOutsideClick: false });

    fireEvent.mouseDown(outside(dialog));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("still closes with Escape when closeOnOutsideClick is false", () => {
    const { onClose, dialog } = renderDialog({ closeOnOutsideClick: false });

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close on a click inside the panel", () => {
    const { onClose } = renderDialog();

    fireEvent.mouseDown(screen.getByRole("button", { name: "Inside" }));

    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ModalDialog – page lock", () => {
  it("makes the page inert while open and frees it when closed", () => {
    const { unmount } = renderDialog();
    expect(appRoot).toHaveAttribute("inert");

    unmount();

    expect(appRoot).not.toHaveAttribute("inert");
  });

  it("leaves the page locked when it closes over another dialog (MH-24)", () => {
    //Another dialog of the page already locked it
    appRoot.setAttribute("inert", "");
    const { unmount } = renderDialog({ role: "alertdialog" });

    unmount();

    expect(appRoot).toHaveAttribute("inert");
  });
});
