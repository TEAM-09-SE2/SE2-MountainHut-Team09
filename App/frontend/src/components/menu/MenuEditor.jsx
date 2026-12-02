import React, { forwardRef, useLayoutEffect, useRef } from "react";
import { Bold, CornerDownRight, Italic, List } from "lucide-react";

const LIST_PREFIX = /^( *)- /;

//"  - Soup" -> { level: 1, content: "Soup" }; a line that is not an item has level -1
const splitLine = (line) => {
  const match = LIST_PREFIX.exec(line);
  if (!match) return { level: -1, content: line.trimStart() };
  return {
    level: Math.floor(match[1].length / 2),
    content: line.slice(match[0].length),
  };
};

const lineStart = (value, index) =>
  index === 0 ? 0 : value.lastIndexOf("\n", index - 1) + 1;

const itemLine = (level, content) => `${"  ".repeat(level)}- ${content}`;

//Wraps the selected text in a marker ("**" bold, "*" italic). The spaces around the selection
//stay outside the markers, and each line is wrapped on its own, because bold and italic end with the line.
function wrapSelection(value, start, end, marker, placeholder) {
  const unwrapped = unwrapSelection(value, start, end, marker);
  if (unwrapped) return unwrapped;
  if (start === end) {
    const insert = `${marker}${placeholder}${marker}`;
    return {
      from: start,
      to: end,
      insert,
      select: [start + marker.length, start + marker.length + placeholder.length],
    };
  }

  const lines = value.slice(start, end).split("\n");
  const wrapped = lines.map((line) => {
    const prefix = LIST_PREFIX.exec(line)?.[0] ?? "";
    const rest = line.slice(prefix.length);
    const core = rest.trim();
    if (!core) return line;
    const lead = rest.slice(0, rest.indexOf(core));
    const trail = rest.slice(rest.indexOf(core) + core.length);
    return `${prefix}${lead}${marker}${core}${marker}${trail}`;
  });
  const insert = wrapped.join("\n");
  return { from: start, to: end, insert, select: [start, start + insert.length] };
}

//Clicking Bold on bold text (or Italic on italic text) removes the markers instead of adding more.
//The markers can be just outside the selection ("**|Dinner|**") or part of it ("|**Dinner**|").
//"**" is bold when at least two asterisks are on each side, "*" italic when the count is odd.
const starsBefore = (text, index) => {
  let count = 0;
  while (index - count > 0 && text[index - count - 1] === "*") count += 1;
  return count;
};
const starsAfter = (text, index) => {
  let count = 0;
  while (text[index + count] === "*") count += 1;
  return count;
};
const isMarked = (left, right, marker) =>
  marker === "**" ? left >= 2 && right >= 2 : left % 2 === 1 && right % 2 === 1;

function unwrapSelection(value, start, end, marker) {
  const selected = value.slice(start, end);
  if (selected.includes("\n")) return null;
  const size = marker.length;

  const inside = [starsAfter(selected, 0), starsBefore(selected, selected.length)];
  if (selected.length > 2 * size && isMarked(inside[0], inside[1], marker)) {
    const insert = selected.slice(size, selected.length - size);
    return { from: start, to: end, insert, select: [start, start + insert.length] };
  }

  const outside = [starsBefore(value, start), starsAfter(value, end)];
  if (selected && isMarked(outside[0], outside[1], marker)) {
    return {
      from: start - size,
      to: end + size,
      insert: selected,
      select: [start - size, end - size],
    };
  }
  return null;
}

//Turns the lines touched by the selection into list items: "list" puts them at the first level,
//"sub" moves them one level deeper (a plain line becomes a sub-item)
function changeLines(value, start, end, mode) {
  //A selection of whole lines ends after the last newline: that next line is not part of it
  const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const from = lineStart(value, start);
  const lineEnd = value.indexOf("\n", last);
  const to = lineEnd === -1 ? value.length : lineEnd;
  const lines = value.slice(from, to).split("\n");
  const single = lines.length === 1;

  const changed = lines.map((line) => {
    if (!single && line.trim() === "") return line;
    const { level, content } = splitLine(line);
    if (mode === "list") return itemLine(0, content);
    return itemLine(level < 0 ? 1 : level + 1, content);
  });
  const insert = changed.join("\n");
  const caret = from + insert.length;
  return { from, to, insert, select: [caret, caret] };
}

//Enter at the end of an item starts the next item at the same level;
//Enter on an empty item ends the list
function continueList(value, caret) {
  const from = lineStart(value, caret);
  const lineEnd = value.indexOf("\n", caret);
  const to = lineEnd === -1 ? value.length : lineEnd;
  const line = value.slice(from, to);
  const match = LIST_PREFIX.exec(line);
  if (!match || caret < from + match[0].length) return null;

  if (line.slice(match[0].length).trim() === "") {
    return { from, to, insert: "", select: [from, from] };
  }
  const insert = `\n${match[0]}`;
  return { from: caret, to: caret, insert, select: [caret + insert.length, caret + insert.length] };
}

//Shortcut names in the tooltips: Cmd on a Mac, Ctrl elsewhere
const MOD_KEY =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "")
    ? "Cmd"
    : "Ctrl";

const TOOL_CLASS =
  "cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-white hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 transition-colors";

//MH-10: the menu text with buttons that write the Markdown for bold, italic, items and sub-items.
//The staff can also type the Markdown themselves; Ctrl/Cmd+B and Ctrl/Cmd+I work too.
const MenuEditor = forwardRef(function MenuEditor(
  { id, value, onChange, readOnly = false, invalid = false, describedBy, labelledBy },
  ref,
) {
  const localRef = useRef(null);
  const textareaRef = ref ?? localRef;
  const pendingSelection = useRef(null);

  //After a change made without execCommand, the caret is put back once React has updated the text
  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    if (!selection || !textareaRef.current) return;
    pendingSelection.current = null;
    textareaRef.current.setSelectionRange(selection[0], selection[1]);
  });

  // Keep formatting changes in the browser's undo history (Ctrl+Z).
  // Direct textarea updates preserve the edit and caret where execCommand is unavailable.
  const applyEdit = ({ from, to, insert, select }) => {
    const textarea = textareaRef.current;
    const expected = value.slice(0, from) + insert + value.slice(to);
    textarea.focus();
    textarea.setSelectionRange(from, to);
    let done = false;
    try {
      done =
        typeof document.execCommand === "function" &&
        document.execCommand(insert ? "insertText" : "delete", false, insert);
    } catch {
      done = false;
    }
    if (done && textarea.value === expected) {
      textarea.setSelectionRange(select[0], select[1]);
    } else {
      pendingSelection.current = select;
      onChange(expected);
    }
  };

  const selection = () => [
    textareaRef.current.selectionStart,
    textareaRef.current.selectionEnd,
  ];

  const bold = () => applyEdit(wrapSelection(value, ...selection(), "**", "bold text"));
  const italic = () => applyEdit(wrapSelection(value, ...selection(), "*", "italic text"));
  const listItem = () => applyEdit(changeLines(value, ...selection(), "list"));
  const subItem = () => applyEdit(changeLines(value, ...selection(), "sub"));

  const handleKeyDown = (event) => {
    if (readOnly) return;
    const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    if (shortcut && event.key.toLowerCase() === "b") {
      event.preventDefault();
      bold();
      return;
    }
    if (shortcut && event.key.toLowerCase() === "i") {
      event.preventDefault();
      italic();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !shortcut && !event.nativeEvent.isComposing) {
      const [start, end] = selection();
      if (start !== end) return;
      const edit = continueList(value, start);
      if (edit) {
        event.preventDefault();
        applyEdit(edit);
      }
    }
  };

  return (
    <div
      className={`rounded-xl border bg-white focus-within:ring-2 focus-within:ring-emerald-600 ${
        invalid ? "border-red-400" : "border-slate-300"
      }`}
    >
      <fieldset
        className="flex min-w-0 flex-wrap items-center gap-0.5 sm:gap-1 border-b border-slate-200 bg-slate-50 rounded-t-xl px-2 py-1.5"
      >
        <legend className="sr-only">Formatting</legend>
        <button type="button" onClick={bold} disabled={readOnly} className={TOOL_CLASS} title={`Bold (${MOD_KEY}+B)`} aria-label="Bold">
          <Bold className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={italic} disabled={readOnly} className={TOOL_CLASS} title={`Italic (${MOD_KEY}+I)`} aria-label="Italic">
          <Italic className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="mx-0.5 sm:mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
        <button type="button" onClick={listItem} disabled={readOnly} className={TOOL_CLASS} title="Make the selected lines list items">
          <List className="h-4 w-4" aria-hidden="true" />
          List item
        </button>
        <button type="button" onClick={subItem} disabled={readOnly} className={TOOL_CLASS} title="Move the selected lines one level deeper">
          <CornerDownRight className="h-4 w-4" aria-hidden="true" />
          Sub-item
        </button>
      </fieldset>
      <textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        readOnly={readOnly}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-labelledby={labelledBy}
        rows={12}
        spellCheck
        placeholder={"**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart"}
        className={`block w-full min-h-64 resize-y rounded-b-xl px-4 py-3 font-mono text-sm leading-relaxed text-slate-900 placeholder:text-slate-500 focus:outline-none ${
          readOnly ? "bg-slate-50 text-slate-600" : "bg-white"
        }`}
      />
    </div>
  );
});

export default MenuEditor;
