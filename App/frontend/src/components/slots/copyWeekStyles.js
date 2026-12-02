//Shared look of the MH-09 "Copy a week" components
export const fieldClass = (hasError) =>
  `w-full min-w-0 border bg-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
    hasError ? "border-red-400" : "border-slate-300"
  }`;
export const primaryButton =
  "cursor-pointer inline-flex items-center justify-center gap-2 bg-emerald-700 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-emerald-800 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed";
export const secondaryButton =
  "cursor-pointer inline-flex items-center justify-center gap-2 bg-white border border-slate-300 text-slate-800 px-4 py-2 rounded-md text-sm font-medium hover:border-emerald-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
export const stepperButton =
  "cursor-pointer w-10 h-10 flex items-center justify-center rounded-lg border border-slate-300 hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed";
export const headingClass = "text-lg font-semibold text-slate-900 focus:outline-none";
export const cardClass = "bg-white p-4 rounded-xl border border-slate-200";

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
