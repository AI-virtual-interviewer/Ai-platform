import clsx from "clsx";

export interface ProgressProps {
  value: number; // 0-100
  inverted?: boolean;
  className?: string;
}

export default function Progress({ value, inverted, className }: ProgressProps) {
  return (
    <div
      className={clsx(
        "h-1.5 w-full overflow-hidden rounded-full",
        inverted ? "bg-white/20" : "bg-surface-sunken",
        className
      )}
    >
      <div
        className={clsx("h-full rounded-full", inverted ? "bg-white" : "bg-primary")}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
