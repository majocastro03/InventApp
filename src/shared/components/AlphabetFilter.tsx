import { cn } from "@/shared/utils/cn";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/**
 * Inicial normalizada de un nombre: sin tildes y en mayúscula (Á→A, ñ→N).
 * Los nombres que empiezan por dígito o símbolo caen en "#".
 */
export function initialOf(name: string): string {
  const c = (name ?? "").trim().charAt(0);
  if (!c) return "#";
  const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  return /[A-Z]/.test(n) ? n : "#";
}

interface AlphabetFilterProps {
  /** Letra seleccionada ("" = todas). */
  value: string;
  onChange: (letter: string) => void;
  /** Iniciales presentes en los datos; las que no estén se muestran deshabilitadas. */
  available?: Set<string>;
}

/** Barra de filtro por inicial (A–Z, más "#" y "Todos"). */
export function AlphabetFilter({ value, onChange, available }: AlphabetFilterProps) {
  const letters = available?.has("#") ? [...LETTERS, "#"] : LETTERS;

  const chip = (label: string, val: string, disabled: boolean) => (
    <button
      key={val || "all"}
      type="button"
      disabled={disabled}
      onClick={() => onChange(val)}
      class={cn(
        "flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 text-xs font-medium transition-colors",
        disabled
          ? "cursor-not-allowed border-border-soft text-faint/40"
          : value === val
            ? "border-accent bg-accent/15 text-accent"
            : "border-border bg-panel-2 text-muted hover:text-fg",
      )}
    >
      {label}
    </button>
  );

  return (
    <div class="flex flex-wrap gap-1">
      {chip("Todos", "", false)}
      {letters.map((l) => chip(l, l, !!available && !available.has(l)))}
    </div>
  );
}
