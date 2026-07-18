import { Badge, type BadgeTone } from "@/shared/components/ui/Badge";
import { formatNumber } from "@/shared/utils/format";
import type { MovementType } from "@/shared/db/schema";

export const movementLabel: Record<MovementType, string> = {
  in: "Entrada",
  out: "Salida",
  adjustment: "Ajuste",
};

const movementTone: Record<MovementType, BadgeTone> = {
  in: "success",
  out: "danger",
  adjustment: "info",
};

export function MovementBadge({ type }: { type: MovementType }) {
  return <Badge tone={movementTone[type]}>{movementLabel[type]}</Badge>;
}

export function signedQty(quantity: number): string {
  return quantity > 0 ? `+${formatNumber(quantity)}` : formatNumber(quantity);
}
