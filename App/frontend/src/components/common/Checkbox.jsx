import React from 'react';

//`disabled` and `describedBy` (id of the text that explains the option) are optional
export default function Checkbox({ id, label, checked, onChange, onBlur, name, disabled = false, describedBy }) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        name={name ?? id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        aria-describedby={describedBy}
        className="w-4 h-4 text-emerald-700 bg-white border-slate-300 rounded focus:ring-emerald-600 focus:ring-2 accent-emerald-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      />
      <label
        htmlFor={id}
        className={`text-xs font-medium select-none ${disabled ? "text-slate-400 cursor-not-allowed" : "text-slate-600 cursor-pointer"}`}
      >
        {label}
      </label>
    </div>
  );
}
