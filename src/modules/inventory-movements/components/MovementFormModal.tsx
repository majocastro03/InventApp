import { useEffect, useState } from "preact/hooks";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import type { MovementType } from "@/shared/db/schema";
import type { ProductView } from "@/modules/products/types";
import { createMovement } from "../services/movementService";

interface MovementFormModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductView[];
  defaultProductId?: number | null;
  onSaved: () => void;
}

const typeOptions: { value: MovementType; label: string }[] = [
  { value: "in", label: "Entrada" },
  { value: "out", label: "Salida" },
  { value: "adjustment", label: "Ajuste" },
];

const amountLabel: Record<MovementType, string> = {
  in: "Cantidad a ingresar",
  out: "Cantidad a retirar",
  adjustment: "Nuevo total (conteo físico)",
};

export function MovementFormModal({ open, onClose, products, defaultProductId, onSaved }: MovementFormModalProps) {
  const toast = useToast();
  const [productId, setProductId] = useState("");
  const [type, setType] = useState<MovementType>("in");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setProductId(defaultProductId ? String(defaultProductId) : "");
      setType("in");
      setAmount("");
      setNote("");
    }
  }, [open, defaultProductId]);

  const selected = products.find((p) => p.id === Number(productId));

  const save = async (e: Event) => {
    e.preventDefault();
    if (!productId) return toast.error("Selecciona un producto");
    const value = Number(amount);
    if (Number.isNaN(value) || (type !== "adjustment" && value <= 0)) {
      return toast.error("Ingresa una cantidad válida");
    }
    setSaving(true);
    try {
      await createMovement({ productId: Number(productId), type, amount: value, note });
      toast.success("Movimiento registrado");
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
      title="Registrar movimiento"
      subtitle="Entrada, salida o ajuste de stock"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Guardando..." : "Registrar"}
          </Button>
        </>
      }
    >
      <form class="flex flex-col gap-4" onSubmit={save}>
        <Field label="Producto" required>
          <Select value={productId} onChange={(e) => setProductId((e.target as HTMLSelectElement).value)}>
            <option value="">— Selecciona un producto —</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (stock: {p.quantity})
              </option>
            ))}
          </Select>
        </Field>

        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-medium text-muted">Tipo de movimiento</span>
          <div class="grid grid-cols-3 gap-2">
            {typeOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setType(opt.value)}
                class={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                  type === opt.value
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-border bg-panel-2 text-muted hover:text-fg",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <Field label={amountLabel[type]} required hint={selected ? `Stock actual: ${selected.quantity}` : undefined}>
          <Input
            type="number"
            min={type === "adjustment" ? "0" : "1"}
            step="1"
            value={amount}
            onInput={(e) => setAmount((e.target as HTMLInputElement).value)}
            placeholder="0"
          />
        </Field>

        <Field label="Nota">
          <Textarea value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} placeholder="Ej. Servicio OS-031, compra, conteo físico..." />
        </Field>
      </form>
    </Modal>
  );
}
