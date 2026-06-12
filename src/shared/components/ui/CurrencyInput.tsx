import { Input } from "./Field";

/** Agrupa los miles con puntos: "1250000" -> "1.250.000". */
function groupThousands(digits: string): string {
  if (!digits) return "";
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

interface CurrencyInputProps {
  /** Valor numérico crudo como cadena de dígitos, p. ej. "85000". */
  value: string;
  /** Devuelve la cadena de dígitos sin formato. */
  onValueChange: (raw: string) => void;
  placeholder?: string;
  class?: string;
  autofocus?: boolean;
}

/**
 * Campo de moneda en pesos colombianos: muestra "$ 1.250.000" mientras el
 * usuario escribe, pero entrega siempre los dígitos crudos ("1250000").
 */
export function CurrencyInput({ value, onValueChange, placeholder = "$ 0", class: className, autofocus }: CurrencyInputProps) {
  const display = value ? `$ ${groupThousands(value)}` : "";

  const handleInput = (e: Event) => {
    const digits = (e.target as HTMLInputElement).value.replace(/\D/g, "");
    onValueChange(digits);
  };

  return (
    <Input
      type="text"
      inputMode="numeric"
      value={display}
      onInput={handleInput}
      placeholder={placeholder}
      class={className}
      autofocus={autofocus}
    />
  );
}
