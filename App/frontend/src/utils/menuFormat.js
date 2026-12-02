//MH-10 menus: Markdown limited to bold (**text**), italic (*text*) and item lists with sub-items
//("- item", sub-items indented by two spaces). See documentation/api.md#mh-10--define-menus.

//Same limit as the API: Unicode code points after trimming
export const MAX_MENU_LENGTH = 5000;

export const menuLength = (text) => Array.from((text ?? "").trim()).length;

//What the API saves for a text: trimmed, and an empty text means "no menu"
export const normalizeMenu = (text) => (text ?? "").trim() || null;

// Match the marker first, then read the text without backtracking over its whitespace.
const LIST_MARKER = /^( *)-(?=\s|$)/;

function readListLine(line) {
  const marker = LIST_MARKER.exec(line);
  if (!marker) return null;
  const text = line.slice(marker[0].length).trimStart();
  if (/[\r\u2028\u2029]/.test(text)) return null;
  return { indent: marker[1].length, text: text.trimEnd() };
}

function appendListItem(list, stack, { indent, text }, offset) {
  // A sub-item is indented at least two spaces more than its parent.
  while (stack.length && indent < stack.at(-1).indent + 2) stack.pop();
  const siblings = stack.at(-1)?.item.children ?? list.items;
  const item = { text, offset, children: [] };
  siblings.push(item);
  stack.push({ indent, item });
}

// Offsets locate blocks, paragraph lines and list items in the normalized source text.
export function parseMenu(text) {
  const blocks = [];
  let paragraph = null;
  let list = null;
  const stack = [];
  let nextOffset = 0;

  for (const rawLine of (text ?? "").replaceAll("\r\n", "\n").split("\n")) {
    const offset = nextOffset;
    nextOffset += rawLine.length + 1;
    const line = rawLine.replaceAll("\t", "  ");
    const item = readListLine(line);

    if (item) {
      paragraph = null;
      if (!item.text) continue;
      if (!list) {
        list = { type: "list", offset, items: [] };
        blocks.push(list);
      }
      appendListItem(list, stack, item, offset);
      continue;
    }

    list = null;
    stack.length = 0;
    const lineText = line.trim();
    if (!lineText) {
      paragraph = null;
      continue;
    }

    if (!paragraph) {
      paragraph = { type: "paragraph", offset, lines: [] };
      blocks.push(paragraph);
    }
    paragraph.lines.push({ text: lineText, offset });
  }

  return blocks;
}

const isSpace = (char) => char === undefined || /\s/.test(char);

function tokenizeInline(text) {
  const tokens = [];
  let plain = "";
  let plainOffset = 0;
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
    let end = i + 1;
    while (text[end] === "*") end += 1;
    if (plain) tokens.push({ text: plain, offset: plainOffset });
    plain = "";
    tokens.push({
      offset: i,
      count: end - i,
      //"2 * 3" is not italic: a marker opens before text and closes after text
      canOpen: !isSpace(text[end]),
      canClose: !isSpace(text[i - 1]),
      closeCount: 0,
      opens: [],
    });
    i = end;
    plainOffset = end;
  }
  if (plain) tokens.push({ text: plain, offset: plainOffset });
  return tokens;
}

function closeEmphasis(token, open) {
  let left = token.count;
  if (!token.canClose) return left;
  while (left > 0 && open.length) {
    const opener = open.at(-1);
    const use = left >= 2 && opener.left >= 2 ? 2 : 1;
    // The pair closest to the text is the innermost one.
    opener.token.opens.push(use === 2 ? "bold" : "italic");
    token.closeCount += 1;
    opener.left -= use;
    left -= use;
    if (opener.left === 0) open.pop();
  }
  return left;
}

function pairEmphasisMarkers(tokens) {
  // Pair each closing run with the nearest open run before it.
  const open = [];
  for (const token of tokens) {
    if (token.count === undefined) continue;
    const left = closeEmphasis(token, open);
    if (left > 0 && token.canOpen) {
      token.literal = 0;
      open.push({ token, left });
    } else {
      token.literal = left;
    }
  }
  // Asterisks of runs that found no partner are shown as they are.
  for (const { token, left } of open) token.literal = left;
}

// Runs of "**" make bold, "*" makes italic, and "\*" is a literal asterisk.
export function parseInline(text) {
  const tokens = tokenizeInline(text);
  pairEmphasisMarkers(tokens);
  const root = [];
  const stack = [root];

  // Each run closes existing nodes, emits any unmatched markers, and then opens new nodes.
  for (const token of tokens) {
    if (token.count === undefined) {
      stack.at(-1).push({ type: "text", offset: token.offset, text: token.text });
      continue;
    }
    stack.length -= token.closeCount;
    if (token.literal > 0) {
      stack.at(-1).push({ type: "text", offset: token.offset, text: "*".repeat(token.literal) });
    }
    for (const type of token.opens.reverse()) {
      const children = [];
      stack.at(-1).push({ type, offset: token.offset, children });
      stack.push(children);
    }
  }
  return root;
}
