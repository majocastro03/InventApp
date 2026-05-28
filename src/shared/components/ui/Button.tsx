import type { ComponentChildren, JSX } from "preact";
import { cn } from "@/shared/utils/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

interface ButtonProps extends Omit<JSX.IntrinsicElements["button"], "size"> {
  variant?: Variant;
  size?: Size;
  children?: ComponentChildren;
}

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover shadow-sm",
  secondary: "bg-white/[0.06] text-fg hover:bg-white/[0.1] border border-border",
  ghost: "text-muted hover:text-fg hover:bg-white/[0.05]",
  danger: "bg-red-500/90 text-white hover:bg-red-500",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
};

export function Button({ variant = "primary", size = "md", class: className, children, ...rest }: ButtonProps) {
  return (
    <button
      class={cn(
        "inline-flex items-center justify-center rounded-lg font-medium transition-colors",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
        "disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        className as string,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
