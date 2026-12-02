// MH-10 / MH-11 menus: Markdown limited to bold (**text**), italic (*text*)
// and bullet lists ("- item", sub-items indented by two spaces). No HTML is ever parsed.

const LIST_ITEM_REGEX = /^( *)-(?:\s+(.*))?$/;

const isWhitespace = (char) => char === undefined || /\s/.test(char);

function readAsteriskRun(text, startIndex) {
  let end = startIndex;
  while (text[end] === "*") {
    end += 1;
  }
  return end;
}

function tokenizeInline(text) {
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

    const end = readAsteriskRun(text, i);
    if (plain) {
      tokens.push({ text: plain });
      plain = "";
    }
    tokens.push({
      count: end - i,
      canOpen: !isWhitespace(text[end]),
      canClose: !isWhitespace(text[i - 1]),
      closes: [],
      opens: [],
      literal: 0,
    });
    i = end;
  }

  if (plain) {
    tokens.push({ text: plain });
  }
  return tokens;
}

function matchClosingToken(token, openStack) {
  let remaining = token.count;
  while (remaining > 0 && token.canClose && openStack.length > 0) {
    const opener = openStack.at(-1);
    const width = remaining >= 2 && opener.left >= 2 ? 2 : 1;
    const kind = width === 2 ? "bold" : "italic";
    opener.token.opens.unshift(kind);
    token.closes.push(kind);
    opener.left -= width;
    remaining -= width;
    if (opener.left === 0) {
      openStack.pop();
    }
  }
  return remaining;
}

function pairAsteriskRuns(tokens) {
  const openStack = [];
  for (const token of tokens) {
    if (token.count === undefined) {
      continue;
    }
    const remaining = matchClosingToken(token, openStack);
    if (remaining > 0 && token.canOpen) {
      openStack.push({ token, left: remaining });
    } else {
      token.literal = remaining;
    }
  }
  for (const { token, left } of openStack) {
    token.literal = left;
  }
}

function buildInlineTree(tokens) {
  let nodeSeq = 0;
  const nextId = (prefix) => `${prefix}-${nodeSeq++}`;
  const root = [];
  const stack = [root];

  const pushText = (value) => {
    const current = stack.at(-1);
    const last = current.at(-1);
    if (last?.type === "text") {
      last.value += value;
    } else {
      current.push({ id: nextId("txt"), type: "text", value });
    }
  };

  for (const token of tokens) {
    if (token.count === undefined) {
      pushText(token.text);
      continue;
    }
    for (let k = 0; k < token.closes.length; k += 1) {
      stack.pop();
    }
    if (token.literal > 0) {
      pushText("*".repeat(token.literal));
    }
    for (const kind of token.opens) {
      const node = { id: nextId(kind), type: kind, children: [] };
      stack.at(-1).push(node);
      stack.push(node.children);
    }
  }

  return root;
}

export function parseInline(text) {
  const tokens = tokenizeInline(text ?? "");
  pairAsteriskRuns(tokens);
  return buildInlineTree(tokens);
}

export function parseMenu(text) {
  const blocks = [];
  let paragraph = null;
  let list = null;
  let stack = [];
  let seq = 0;

  const closeList = () => {
    list = null;
    stack = [];
  };

  const normalizedLines = (text ?? "").replaceAll("\r\n", "\n").split("\n");
  for (const rawLine of normalizedLines) {
    const line = rawLine.replaceAll("\t", "  ");
    const match = LIST_ITEM_REGEX.exec(line);

    if (match) {
      paragraph = null;
      const itemText = (match[2] ?? "").trim();
      if (!itemText) {
        continue;
      }
      if (!list) {
        list = { id: `list-${seq++}`, type: "list", items: [] };
        blocks.push(list);
      }
      const indent = match[1].length;
      while (stack.length > 0 && indent < stack.at(-1).indent + 2) {
        stack.pop();
      }
      const item = { id: `item-${seq++}`, text: itemText, children: [] };
      if (stack.length > 0) {
        stack.at(-1).item.children.push(item);
      } else {
        list.items.push(item);
      }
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
      paragraph = { id: `para-${seq++}`, type: "paragraph", lines: [] };
      blocks.push(paragraph);
    }
    paragraph.lines.push({ id: `line-${seq++}`, text: line.trim() });
  }

  return blocks;
}