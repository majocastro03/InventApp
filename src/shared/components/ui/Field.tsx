import type { ComponentChildren, JSX } from "preact";
import { cn } from "@/shared/utils/cn";

const baseControl =
  "w-full rounded-lg border border-border bg-panel-2 px-3 text-sm text-fg placeholder:text-faint " +
  "transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 " +
  "disabled:opacity-50";

interface FieldProps {
  label?: ComponentChildren;
  hint?: ComponentChildren;
  error?: string;
  required?: boolean;
  class?: string;
  children: ComponentChildren;
}

export function Field({ label, hint, error, required, class: className, children }: FieldProps) {
  return (
    <label class={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <span class="text-xs font-medium text-muted">
          {label}
          {required ? <span class="text-red-400"> *</span> : null}
        </span>
      ) : null}
      {children}
      {error ? (
        <span class="text-xs text-red-400">{error}</span>
      ) : hint ? (
        <span class="text-xs text-faint">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({ class: className, ...rest }: JSX.IntrinsicElements["input"]) {
  return <input class={cn(baseControl, "h-10", className as string)} {...rest} />;
}

export function Textarea({ class: className, ...rest }: JSX.IntrinsicElements["textarea"]) {
  return <textarea class={cn(baseControl, "py-2 min-h-[80px]", className as string)} {...rest} />;
}

export function Select({ class: className, children, ...rest }: JSX.IntrinsicElements["select"]) {
  return (
    <select class={cn(baseControl, "h-10 appearance-none pr-8", className as string)} {...rest}>
      {children}
    </select>
  );
}
