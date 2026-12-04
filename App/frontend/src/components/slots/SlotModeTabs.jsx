import React, { useRef } from "react";
import { CalendarDays, Copy } from "lucide-react";

//The two activities of the slot capacity page (MH-02 and MH-09), as tabs.
//Keyboard: left/right arrows, Home and End move between the tabs (WAI-ARIA tabs pattern).
export const SLOT_MODES = [
  { id: "day", label: "Edit a day", icon: CalendarDays },
  { id: "copy", label: "Copy a week", icon: Copy },
];

export const slotModeTabId = (mode) => `slot-mode-tab-${mode}`;
export const SLOT_MODE_PANEL_ID = "slot-mode-panel";

export default function SlotModeTabs({ mode, onChange }) {
  const tabRefs = useRef({});

  const select = (index) => {
    const next = SLOT_MODES[(index + SLOT_MODES.length) % SLOT_MODES.length].id;
    onChange(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event, index) => {
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: SLOT_MODES.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      select(moves[event.key]);
    }
  };

  return (
    <div role="tablist" aria-label="What do you want to do?" className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
      {SLOT_MODES.map(({ id, label, icon: Icon }, index) => {
        const active = id === mode;
        return (
          <button
            key={id}
            ref={(element) => {
              tabRefs.current[id] = element;
            }}
            id={slotModeTabId(id)}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={SLOT_MODE_PANEL_ID}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              active ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
