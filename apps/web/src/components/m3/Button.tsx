import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  filled:
    "bg-primary text-on-primary shadow-xs hover:brightness-95 hover:shadow-sm active:scale-[0.97] disabled:opacity-45",
  tonal:
    "bg-secondary-container text-on-secondary-container hover:brightness-95 active:scale-[0.97] disabled:opacity-45",
  outlined:
    "border border-outline text-primary bg-transparent hover:bg-primary/8 active:bg-primary/14 active:scale-[0.97] disabled:opacity-45",
  text:
    "text-primary bg-transparent hover:bg-primary/8 active:bg-primary/14 active:scale-[0.97] disabled:opacity-45",
  danger:
    "bg-error text-on-error shadow-xs hover:brightness-95 hover:shadow-sm active:scale-[0.97] disabled:opacity-45",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs gap-1.5",
  md: "h-10 px-5 text-sm gap-2",
  lg: "h-12 px-6 text-sm gap-2",
};

export function Button({
  variant = "filled",
  size = "md",
  loading = false,
  icon,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-full font-medium tracking-[0.01em] transition-[background-color,color,transform,filter,box-shadow] duration-150 m3-ease-standard cursor-pointer disabled:cursor-not-allowed select-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
