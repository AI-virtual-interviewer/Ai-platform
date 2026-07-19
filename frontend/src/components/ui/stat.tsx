import { ReactNode } from "react";
import clsx from "clsx";

export interface StatProps {
  label: string;
  value: ReactNode;
  inverted?: boolean;
  className?: string;
}

export default function Stat({ label, value, inverted, className }: StatProps) {
  return (
    <div className={clsx("flex flex-col gap-1", className)}>
      <span
        className={clsx(
          "text-[11px] font-bold uppercase tracking-label",
          inverted ? "text-white/70" : "text-ink-muted"
        )}
      >
        {label}
      </span>
      <span
        className={clsx(
          "font-heading text-2xl font-semibold",
          inverted ? "text-white" : "text-primary"
        )}
      >
        {value}
      </span>
    </div>
  );
}
