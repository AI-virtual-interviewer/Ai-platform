import { HTMLAttributes } from "react";
import clsx from "clsx";

export default function SectionLabel({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={clsx("text-xs font-bold uppercase tracking-label text-ink-muted", className)}
      {...props}
    />
  );
}
