import { HTMLAttributes } from "react";
import clsx from "clsx";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  inverted?: boolean;
  padded?: boolean;
}

export default function Card({ inverted, padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={clsx(
        "rounded-card border shadow-card",
        inverted ? "border-primary bg-primary text-white" : "border-line bg-white",
        padded && "p-6",
        className
      )}
      {...props}
    />
  );
}
