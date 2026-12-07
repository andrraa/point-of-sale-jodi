import type { HTMLAttributes, ReactNode } from "react";

type CardVariant = "filled" | "outlined" | "elevated";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const CARD_CLASSES: Record<CardVariant, string> = {
  filled: "bg-surface-container-low",
  outlined: "bg-surface-container-lowest border border-outline-variant",
  elevated: "bg-surface-container-lowest shadow-sm border border-outline-variant/40",
};

export function Card({ variant = "outlined", className = "", children, ...rest }: CardProps) {
  return (
    <div className={`rounded-2xl ${CARD_CLASSES[variant]} ${className}`} {...rest}>
      {children}
    </div>
  );
}
