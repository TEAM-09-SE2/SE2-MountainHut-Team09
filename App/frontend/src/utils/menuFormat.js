//MH-10 menus: Markdown limited to bold (**text**), italic (*text*) and item lists with sub-items
//("- item", sub-items indented by two spaces). See documentation/api.md#mh-10--define-menus.

//Same limit as the API: Unicode code points after trimming
export const MAX_MENU_LENGTH = 5000;

export const menuLength = (text) => Array.from((text ?? "").trim()).length;

//What the API saves for a text: trimmed, and an empty text means "no menu"
export const normalizeMenu = (text) => (text ?? "").trim() || null;

//"- item", and also a bare "-" (an item left empty, e.g. after pressing Enter at the end of a list)
const LIST_ITEM = /^( *)-(?:\s+(.*))?$/;

//Text -> blocks: { type: "paragraph", lines: [string] } or { type: "list", items: [{ text, children }] }
export function parseMenu(text) {
  const blocks = [];
  let paragraph = null;
  let list = null;
  //Open items of the current list with their indentation, outermost first
  let stack = [];

  const closeList = () => {
    list = null;
    stack = [];
  };

  for (const rawLine of (text ?? "").replaceAll("\r\n", "\n").split("\n")) {
    const line = rawLine.replaceAll("\t", "  ");
    const match = LIST_ITEM.exec(line);

    if (match) {
      paragraph = null;
      const itemText = (match[2] ?? "").trim();
      //An empty item shows nothing, so hikers never see a stray "-"
      if (!itemText) continue;
      if (!list) {
        list = { type: "list", items: [] };
        blocks.push(list);
      }
      //A sub-item is indented at least two spaces more than its parent;
      //items with the same indentation are at the same level
      const indent = match[1].length;
      while (stack.length && indent < stack.at(-1).indent + 2) stack.pop();
      const item = { text: itemText, children: [] };
      if (stack.length) stack.at(-1).item.children.push(item);
      else list.items.push(item);
      stack.push({ indent, item });
      continue;
    }

    if (line.trim() === "") {
      paragraph = null;
      closeList();
      continue;
    }

    closeList();
    if (!paragraph) {
      paragraph = { type: "paragraph", lines: [] };
      blocks.push(paragraph);
    }
    paragraph.lines.push(line.trim());
  }

  return blocks;
}

const isSpace = (char) => char === undefined || /\s/.test(char);

//Text of one line -> parts: strings, { bold: [parts] } and { italic: [parts] }.
//Runs of "*" pair up like in Markdown: "**" makes bold, "*" italic, a marker without a partner
//stays as it is, and "\*" is a literal asterisk. One pass over the line, so long lines stay fast.
export function parseInline(text) {
  //1. Split the line into text and runs of asterisks
  const tokens = [];
  let plain = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\\" && text[i + 1] === "*") {
      plain += "*";
      i += 2;
      continue;
    }
    if (text[i] !== "*") {
      plain += text[i];
      i += 1;
      continue;
    }
    let end = i;
    while (text[end] === "*") end += 1;
    if (plain) tokens.push({ text: plain });
    plain = "";
    tokens.push({
      count: end - i,
      //"2 * 3" is not italic: a marker opens before text and closes after text
      canOpen: !isSpace(text[end]),
      canClose: !isSpace(text[i - 1]),
      closes: [],
      opens: [],
    });
    i = end;
  }
  if (plain) tokens.push({ text: plain });

  //2. Pair each closing run with the nearest open run before it.
  //The pairs are always nested, because the runs opened after the matched one are dropped.
  const open = [];
  for (const token of tokens) {
    if (token.count === undefined) continue;
    let left = token.count;
    while (left > 0 && token.canClose && open.length) {
      const opener = open.at(-1);
      const use = left >= 2 && opener.left >= 2 ? 2 : 1;
      const kind = use === 2 ? "bold" : "italic";
      //The first pair uses the asterisks next to the text, so it is the innermost one
      opener.token.opens.unshift(kind);
      token.closes.push(kind);
      opener.left -= use;
      left -= use;
      if (opener.left === 0) open.pop();
    }
    if (left > 0 && token.canOpen) {
      token.literal = 0;
      open.push({ token, left });
    } else {
      token.literal = left;
    }
  }
  //Asterisks of runs that found no partner are shown as they are
  for (const { token, left } of open) token.literal = left;

  //3. Build the tree: closings, then the asterisks left over, then the openings
  const root = [];
  const stack = [root];
  const push = (part) => {
    const parts = stack.at(-1);
    if (typeof part === "string" && typeof parts.at(-1) === "string") {
      parts[parts.length - 1] += part;
    } else {
      parts.push(part);
    }
  };
  for (const token of tokens) {
    if (token.count === undefined) {
      push(token.text);
      continue;
    }
    for (let k = 0; k < token.closes.length; k += 1) stack.pop();
    if (token.literal > 0) push("*".repeat(token.literal));
    for (const kind of token.opens) {
      const node = { [kind]: [] };
      push(node);
      stack.push(node[kind]);
    }
  }
  return root;
}
