import React, { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MAX_PASSAGE_POINTS, MAX_PASSAGE_POINT_LENGTH } from "../../utils/hikeFormat";

//Optional intermediate passage points, in the order of the route.
//`onChange(points, removedIndex)` gets the index of a removed point, `onBlur(index)` the point left.
export default function PassagePointsEditor({ points, errors = [], listError, onChange, onBlur, disabled }) {
  const listRef = useRef(null);
  //Index of the input to focus after an add or a remove
  const [focusIndex, setFocusIndex] = useState(null);
  const full = points.length >= MAX_PASSAGE_POINTS;

  useEffect(() => {
    if (focusIndex === null) return;
    const target = listRef.current?.querySelector(`[data-point-index="${focusIndex}"]`);
    (target ?? document.getElementById("add-passage-point"))?.focus();
    setFocusIndex(null);
  }, [focusIndex]);

  const update = (index, value) => onChange(points.map((p, i) => (i === index ? value : p)));
  const remove = (index) => {
    onChange(points.filter((_, i) => i !== index), index);
    setFocusIndex(Math.min(index, points.length - 2));
  };
  const add = () => {
    onChange([...points, ""]);
    setFocusIndex(points.length);
  };

  return (
    <fieldset className="mb-4">
      <legend className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
        Passage points <span className="normal-case font-normal text-slate-500">· optional</span>
      </legend>

      {points.length > 0 && (
        <ol ref={listRef} className="space-y-2 mb-2">
          {points.map((point, index) => {
            const id = `passage-point-${index}`;
            const error = errors[index];
            return (
              <li key={index /* points have no id: the position identifies them */}>
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold"
                  >
                    {index + 1}
                  </span>
                  <label htmlFor={id} className="sr-only">
                    Passage point {index + 1}
                  </label>
                  <input
                    id={id}
                    data-point-index={index}
                    type="text"
                    value={point}
                    onChange={(e) => update(index, e.target.value)}
                    onBlur={() => onBlur(index)}
                    disabled={disabled}
                    placeholder="e.g. Viso Mozzo"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-error` : undefined}
                    className={`flex-1 min-w-0 px-3 py-2 bg-white border ${
                      error
                        ? "border-red-400 focus:ring-red-400"
                        : "border-slate-200 focus:border-emerald-600 focus:ring-emerald-600"
                    } rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-opacity-20 disabled:bg-slate-50`}
                  />
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    disabled={disabled}
                    aria-label={`Remove passage point ${index + 1}`}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-slate-500 hover:text-red-600 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>
                {error && (
                  <p id={`${id}-error`} className="mt-1 ml-8 text-xs text-red-600">
                    {error}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <button
        id="add-passage-point"
        type="button"
        onClick={add}
        disabled={disabled || full}
        className="cursor-pointer inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
      >
        <Plus className="w-4 h-4" aria-hidden="true" /> Add passage point
      </button>
      <p className="mt-1 text-xs text-slate-500">
        In the order of the route · at most {MAX_PASSAGE_POINTS} points, {MAX_PASSAGE_POINT_LENGTH}{" "}
        characters each
        {full && " · you have reached the maximum"}
      </p>
      {listError && <p className="mt-1 text-xs text-red-600">{listError}</p>}
    </fieldset>
  );
}
