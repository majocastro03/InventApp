import { useEffect, useState } from "preact/hooks";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Textarea } from "@/shared/components/ui/Field";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { useToast } from "@/shared/components/ui/Toast";
import { formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import type { ProductView } from "@/modules/products/types";
import { createMovement } from "../services/movementService";
import type { CreateMovementInput } from "../types";

/** Entrada o ajuste: los dos movimientos de un solo producto y sin precio de venta. */
type StockMovementType = CreateMovementInput["type"];

interface MovementFormModalProps {
  open: boolean;
  onClose: () => void;
  type: StockMovementType;
  products: ProductView[];
  defaultProductId?: number | null;
  onSaved: () => void;
}

const COPY: Record<StockMovementType, { title: string; subtitle: string; amountLabel: string; submit: string; hint: string }> = {
  in: {
    title: "Registrar entrada",
    subtitle: "Ingreso de unidades al inventario",
    amountLabel: "Cantidad a ingresar",
    submit: "Registrar entrada",
    hint: "Ej. compra a proveedor, devolución de un servicio...",
  },
  adjustment: {
    title: "Registrar ajuste",
    subtitle: "Corrección del stock según el conteo físico",
    amountLabel: "Nuevo total (conteo físico)",
    submit: "Registrar ajuste",
    hint: "Ej. conteo físico, corrección de faltante...",
  },
};

export function MovementFormModal({ open, onClose, type, products, defaultProductId, onSaved }: MovementFormModalProps) {
  const toast = useToast();
  const copy = COPY[type];
  const [productId, setProductId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setProductId(defaultProductId ? String(defaultProductId) : "");
      setAmount("");
      setNote("");
    }
  }, [open, defaultProductId, type]);

  const selected = products.find((p) => p.id === Number(productId));
  const unit = selected ? unitShort[toUnit(selected.unit)] : "";
  const amountNum = Number(amount);
  const hasAmount = amount.trim() !== "" && !Number.isNaN(amountNum);

  // En un ajuste el campo es el total contado: mostramos la diferencia que se registrará.
  const delta = selected && hasAmount ? Math.round((Math.max(0, amountNum) - selected.quantity) * 1000) / 1000 : 0;

  const save = async (e: Event) => {
    e.preventDefault();
    if (!productId) return toast.error("Selecciona un producto");
    if (!hasAmount || amountNum < 0) return toast.error("Ingresa una cantidad válida");
    if (type === "in" && amountNum <= 0) return toast.error("La cantidad debe ser mayor a 0");

    setSaving(true);
    try {
      await createMovement({ productId: Number(productId), type, amount: amountNum, note });
      toast.success(type === "in" ? "Entrada registrada" : "Ajuste registrado");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el movimiento");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={copy.title}
      subtitle={copy.subtitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Guardando..." : copy.submit}
          </Button>
        </>
      }
    >
      <form class="flex flex-col gap-4" onSubmit={save}>
        {/* Etiqueta a mano (no Field): el buscador es interactivo y un <label> reenviaría los clics. */}
        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-medium text-muted">
            Producto<span class="text-red-400"> *</span>
          </span>
          <SearchableSelect
            options={products.map((p) => ({
              id: p.id,
              label: `${p.name} (stock: ${formatNumber(p.quantity)} ${unitShort[toUnit(p.unit)]})`,
            }))}
            value={productId ? Number(productId) : null}
            onChange={(id) => setProductId(id ? String(id) : "")}
            placeholder="— Selecciona un producto —"
            searchPlaceholder="Buscar producto..."
            emptyLabel="No hay productos registrados"
          />
        </div>

        <Field
          label={copy.amountLabel}
          required
          hint={selected ? `Stock actual: ${formatNumber(selected.quantity)} ${unit}` : undefined}
        >
          <Input
            type="number"
            min="0"
            step="any"
            value={amount}
            onInput={(e) => setAmount((e.target as HTMLInputElement).value)}
            placeholder="0"
          />
        </Field>

        {type === "adjustment" && selected && hasAmount ? (
          <div class="flex items-center justify-between rounded-lg border border-border bg-panel-2 px-4 py-3 text-sm">
            <span class="text-muted">Diferencia a registrar</span>
            <span
              class={
                "font-semibold tabular-nums " +
                (delta > 0 ? "text-emerald-400" : delta < 0 ? "text-red-400" : "text-muted")
              }
            >
              {delta > 0 ? `+${formatNumber(delta)}` : formatNumber(delta)} {unit}
            </span>
          </div>
        ) : null}

        <Field label="Nota">
          <Textarea
            value={note}
            onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
            placeholder={copy.hint}
          />
        </Field>
      </form>
    </Modal>
  );
}
