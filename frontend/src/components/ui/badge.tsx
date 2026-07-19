import { HTMLAttributes } from "react";
import clsx from "clsx";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
}

const tones: Record<Tone, string> = {
  neutral: "bg-surface-alt text-ink-secondary",
  brand: "bg-primary-light text-primary",
  success: "bg-success-light text-success",
  warning: "bg-warning-light text-warning",
  danger: "bg-danger-light text-danger",
};

export default function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded px-2 py-1 text-[11px] font-bold uppercase tracking-label",
        tones[tone],
        className
      )}
      {...props}
    />
  );
}
