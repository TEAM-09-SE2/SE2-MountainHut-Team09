import { render, screen, within } from "@testing-library/react";
import MenuMarkdown from "../../../src/components/menu/MenuMarkdown";
import { MAX_MENU_LENGTH, menuLength, normalizeMenu } from "../../../src/utils/menuFormat";

describe("MenuMarkdown", () => {
  it("renders paragraphs, emphasis, and nested list items", () => {
    render(<MenuMarkdown menu={"**Dinner**\r\nToday only\r\n\r\n- Soup\r\n  - *With bread*\r\n- Pie\r\n- "} />);

    expect(screen.getByText("Dinner", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/Today only/).querySelector("br")).toBeInTheDocument();
    const [outer, nested] = screen.getAllByRole("list");
    expect(outer).toContainElement(nested);
    expect(within(nested).getByText("With bread", { selector: "em" })).toBeInTheDocument();
    expect(within(outer).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Pie")).toBeInTheDocument();
  });

  it("shows unsupported markup, escaped asterisks and unmatched markers as text", () => {
    const html = '<img src="missing" alt="Menu image">';
    const { container } = render(
      <MenuMarkdown menu={`${html}\n[Book](/booking)\n\\*literal\\*\n*unmatched`} />,
    );

    expect(container.textContent).toContain(html);
    expect(container.textContent).toContain("[Book](/booking)");
    expect(container.textContent).toContain("*literal*");
    expect(container.textContent).toContain("*unmatched");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("em")).toBeNull();
  });
});

describe("menu text limits", () => {
  it("counts trimmed Unicode code points, including characters outside the BMP", () => {
    const menu = "🍲".repeat(MAX_MENU_LENGTH);

    expect(menuLength(`  ${menu}\n`)).toBe(5000);
    expect(menuLength(`${menu}!`)).toBe(5001);
    expect(normalizeMenu(`  ${menu}\n`)).toBe(menu);
    expect(normalizeMenu(" \n\t")).toBeNull();
  });
});
