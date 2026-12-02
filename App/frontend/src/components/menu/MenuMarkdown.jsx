import React from "react";
import { parseInline, parseMenu } from "../../utils/menuFormat";

function Inline({ parts }) {
  return parts.map((part) => {
    if (part.type === "text") {
      return <React.Fragment key={part.id}>{part.value}</React.Fragment>;
    }
    if (part.type === "bold") {
      return (
        <strong key={part.id} className="font-semibold text-slate-900">
          <Inline parts={part.children} />
        </strong>
      );
    }
    return (
      <em key={part.id} className="italic">
        <Inline parts={part.children} />
      </em>
    );
  });
}

function MenuList({ items, depth }) {
  const listStyle = depth === 0 ? "list-disc" : "list-[circle] mt-1";
  return (
    <ul className={`${listStyle} pl-5 space-y-1 marker:text-slate-400`}>
      {items.map((item) => (
        <li key={item.id} className="break-words">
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
    <div className={`space-y-3 text-sm leading-relaxed text-slate-700 ${className}`}>
      {blocks.map((block) =>
        block.type === "list" ? (
          <MenuList key={block.id} items={block.items} depth={0} />
        ) : (
          <p key={block.id} className="break-words">
            {block.lines.map((line, lineIndex) => (
              <React.Fragment key={line.id}>
                {lineIndex > 0 && <br />}
                <Inline parts={parseInline(line.text)} />
              </React.Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}