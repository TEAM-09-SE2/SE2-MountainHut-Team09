import React from "react";
import { parseInline, parseMenu } from "../../utils/menuFormat";

//Renders a menu (MH-10/MH-11) with only bold, italic and lists with sub-items.
//Every piece of text goes through React as plain text, never as HTML, so a menu can't inject code.
function Inline({ parts }) {
  return parts.map((part, index) => {
    if (typeof part === "string") return part;
    if (part.bold) {
      return (
        <strong key={index} className="font-semibold">
          <Inline parts={part.bold} />
        </strong>
      );
    }
    return (
      <em key={index}>
        <Inline parts={part.italic} />
      </em>
    );
  });
}

function MenuList({ items, depth }) {
  return (
    <ul
      className={`${depth === 0 ? "list-disc" : "list-[circle] mt-1"} pl-5 space-y-1 marker:text-slate-400`}
    >
      {items.map((item, index) => (
        <li key={index} className="wrap-break-word">
          <Inline parts={parseInline(item.text)} />
          {item.children.length > 0 && (
            <MenuList items={item.children} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

export default function MenuMarkdown({ menu, className = "" }) {
  const blocks = parseMenu(menu);

  return (
    <div className={`space-y-3 text-sm leading-relaxed text-slate-800 ${className}`}>
      {blocks.map((block, index) =>
        block.type === "list" ? (
          <MenuList key={index} items={block.items} depth={0} />
        ) : (
          <p key={index} className="wrap-break-word">
            {block.lines.map((line, lineIndex) => (
              <React.Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                <Inline parts={parseInline(line)} />
              </React.Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
