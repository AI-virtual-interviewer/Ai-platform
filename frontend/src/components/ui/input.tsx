import { InputHTMLAttributes, forwardRef } from "react";
import clsx from "clsx";

const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={clsx(
        "w-full rounded-t bg-white px-3 py-4 text-base text-ink placeholder:text-ink-faint",
        "border-0 border-b border-ink-faint focus:border-primary focus:outline-none focus:ring-0",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export default Input;
