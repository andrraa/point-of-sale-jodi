import type { ReactNode } from "react";

type BadgeTone = "primary" | "neutral" | "success" | "warning" | "error";

const TONE_CLASSES: Record<BadgeTone, string> = {
  primary: "bg-primary-container text-on-primary-container",
  neutral: "bg-surface-container-highest text-on-surface-variant",
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-error-container text-on-error-container",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
