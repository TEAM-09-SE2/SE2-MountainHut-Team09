import React from "react";
import { Minus, Plus } from "lucide-react";
import FieldError from "./FieldError";
import { stepperButton } from "./copyWeekStyles";
import { MAX_COPY_WEEKS } from "../../utils/weeks";

//Number of consecutive weeks to fill (1-12), with − and + buttons
export default function WeeksStepper({ value, onChange, onBlur, error, hint }) {
  const weeks = Number(value);
  const valid = Number.isInteger(weeks) && weeks >= 1 && weeks <= MAX_COPY_WEEKS;
  return (
    <div>
      <label htmlFor="repeat-weeks" className="block text-sm font-semibold text-slate-700 mb-1.5">
        Weeks to fill
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="One week less"
          onClick={() => onChange(String(valid ? Math.max(1, weeks - 1) : 1))}
          disabled={valid && weeks <= 1}
          className={stepperButton}
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <input
          id="repeat-weeks"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_COPY_WEEKS}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "repeat-weeks-error repeat-weeks-hint" : "repeat-weeks-hint"}
          className={`w-20 flex-none border bg-white rounded-lg px-3 py-2 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
            error ? "border-red-400" : "border-slate-300"
          }`}
        />
        <button
          type="button"
          aria-label="One week more"
          onClick={() => onChange(String(valid ? Math.min(MAX_COPY_WEEKS, weeks + 1) : 1))}
          disabled={valid && weeks >= MAX_COPY_WEEKS}
          className={stepperButton}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p id="repeat-weeks-hint" className="mt-1.5 text-sm text-slate-500">
        {hint}
      </p>
      <FieldError id="repeat-weeks-error">{error}</FieldError>
    </div>
  );
}
