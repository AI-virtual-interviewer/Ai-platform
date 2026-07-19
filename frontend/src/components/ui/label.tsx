import { LabelHTMLAttributes } from "react";
import clsx from "clsx";

export default function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={clsx("block text-sm font-bold uppercase tracking-label text-primary", className)}
      {...props}
    />
  );
}
