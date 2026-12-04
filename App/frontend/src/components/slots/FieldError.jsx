import React from "react";
import { AlertCircle } from "lucide-react";

//Error under a field of the copy form; `alert` makes it announced and focusable (errors of the API)
const FieldError = React.forwardRef(({ id, children, alert = false }, ref) =>
  children ? (
    <p
      id={id}
      ref={ref}
      tabIndex={alert ? -1 : undefined}
      role={alert ? "alert" : undefined}
      className="mt-1.5 text-sm text-red-700 flex items-start gap-1.5 focus:outline-none"
    >
      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  ) : null,
);
FieldError.displayName = "FieldError";

export default FieldError;
