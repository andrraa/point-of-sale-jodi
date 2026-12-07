import { forwardRef, useId, type InputHTMLAttributes } from "react";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, helperText, id, className = "", required, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-xs font-medium text-on-surface-variant">
        {label}
        {required ? <span className="text-error ml-0.5">*</span> : null}
      </label>
      <input
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        className={`h-11 w-full rounded-xl border bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 transition-colors focus:border-primary focus:outline-none disabled:opacity-50 ${
          error ? "border-error focus:border-error" : "border-outline-variant hover:border-outline"
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-error" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-on-surface-variant">{helperText}</p>
      ) : null}
    </div>
  );
});
