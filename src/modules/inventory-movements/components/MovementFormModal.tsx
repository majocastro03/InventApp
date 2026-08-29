import { useEffect, useMemo, useState } from "preact/hooks";
import { ArrowDownToLine, Minus, Plus, Scale, Trash2, X } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Textarea } from "@/shared/components/ui/Field";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import { formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import type { ProductView } from "@/modules/products/types";
import { createMovements } from "../services/movementService";
import type { CreateMovementInput } from "../types";
import { ProductCatalog, codeOf } from "./ProductCatalog";

/** Entrada o ajuste: los dos movimientos sin precio de venta. */
type StockMovementType = CreateMovementInput["type"];

interface MovementLine {
  product: ProductView;
  /** Cantidad como texto, para no pelear con el input mientras se escribe. */
  amount: string;
}

interface MovementFormModalProps {
  open: boolean;
  onClose: () => void;
  type: StockMovementType;
  products: ProductView[];
  defaultProductId?: number | null;
  onSaved: () => void;
}

const COPY: Record<
  StockMovementType,
  {
    title: string;
    subtitle: string;
    amountLabel: string;
    submit: string;
    hint: string;
    addLabel: string;
    emptyTitle: string;
    listLabel: string;
    icon: typeof ArrowDownToLine;
  }
> = {
  in: {
    title: "Registrar entrada",
    subtitle: "Busca los productos en el catálogo y anota las unidades que ingresan",
    amountLabel: "Cantidad a ingresar",
    submit: "Registrar entrada",
    hint: "Ej. compra a proveedor, devolución de un servicio...",
    addLabel: "Agregar a la entrada",
    emptyTitle: "Aún no has agregado productos",
    listLabel: "Productos que ingresan",
    icon: ArrowDownToLine,
  },
  adjustment: {
    title: "Registrar ajuste",
    subtitle: "Busca los productos en el catálogo y escribe el total del conteo físico",
    amountLabel: "Nuevo total (conteo físico)",
    submit: "Registrar ajuste",
    hint: "Ej. conteo físico, corrección de faltante...",
    addLabel: "Agregar al ajuste",
    emptyTitle: "Aún no has agregado productos",
    listLabel: "Productos a ajustar",
    icon: Scale,
  },
};

export function MovementFormModal({
  open,
  onClose,
  type,
  products,
  defaultProductId,
  onSaved,
}: MovementFormModalProps) {
  const toast = useToast();
  const copy = COPY[type];
  const Icon = copy.icon;

  const [lines, setLines] = useState<MovementLine[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const preset = defaultProductId ? products.find((p) => p.id === defaultProductId) : undefined;
    // En un ajuste el campo es el total contado: arranca en el stock actual para solo corregirlo.
    setLines(preset ? [{ product: preset, amount: type === "in" ? "1" : String(preset.quantity) }] : []);
    setNote("");
  }, [open, defaultProductId, type]);

  const addProduct = (p: ProductView) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === p.id);
      if (idx >= 0) {
        // En una entrada, volver a tocarlo suma una unidad; en un ajuste el total ya está puesto.
        if (type !== "in") return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], amount: String((Number(next[idx].amount) || 0) + 1) };
        return next;
      }
      return [...prev, { product: p, amount: type === "in" ? "1" : String(p.quantity) }];
    });
  };

  const updateLine = (id: number, amount: string) =>
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, amount } : l)));

  const stepAmount = (id: number, delta: number) =>
    setLines((prev) =>
      prev.map((l) =>
        l.product.id === id
          ? { ...l, amount: String(Math.max(0, Math.round(((Number(l.amount) || 0) + delta) * 1000) / 1000)) }
          : l,
      ),
    );

  const removeLine = (id: number) => setLines((prev) => prev.filter((l) => l.product.id !== id));

  const computed = useMemo(
    () =>
      lines.map((l) => {
        const raw = l.amount.trim();
        const value = Number(raw);
        const valid = raw !== "" && !Number.isNaN(value) && value >= 0;
        // Entrada: el campo son unidades que entran. Ajuste: es el total contado, el delta es la diferencia.
        const delta = !valid
          ? 0
          : type === "in"
            ? Math.round(value * 1000) / 1000
            : Math.round((value - l.product.quantity) * 1000) / 1000;
        const resulting = type === "in" ? Math.round((l.product.quantity + delta) * 1000) / 1000 : value;
        return {
          line: l,
          value,
          delta,
          resulting,
          invalid: !valid || (type === "in" && value <= 0),
        };
      }),
    [lines, type],
  );

  const hasErrors = computed.some((c) => c.invalid);
  const netDelta = computed.reduce((sum, c) => sum + (c.invalid ? 0 : c.delta), 0);

  const save = async () => {
    if (lines.length === 0) return toast.error(`Agrega al menos un producto`);
    const bad = computed.find((c) => c.invalid);
    if (bad) return toast.error(`Ingresa una cantidad válida para "${bad.line.product.name}"`);

    setSaving(true);
    try {
      await createMovements(
        computed.map((c) => ({ productId: c.line.product.id, type, amount: c.value, note })),
      );
      const n = computed.length;
      const done = type === "in" ? "Entrada registrada" : "Ajuste registrado";
      toast.success(n === 1 ? done : `${done} (${n} productos)`);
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
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving || lines.length === 0 || hasErrors}>
            <Icon size={16} />
            {saving ? "Guardando..." : copy.submit}
          </Button>
        </>
      }
    >
      <div class="grid grid-cols-1 gap-5 lg:h-[64vh] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* ───────── Catálogo: filtros + tabla ───────── */}
        <ProductCatalog
          products={products}
          selectedIds={lines.map((l) => l.product.id)}
          onPick={addProduct}
          resetKey={open}
          addLabel={copy.addLabel}
        />

        {/* ───────── Productos seleccionados ───────── */}
        <section class="flex min-h-0 flex-col gap-3 lg:border-l lg:border-border lg:pl-5">
          <div class="flex shrink-0 items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted">
              {copy.listLabel}
              {lines.length > 0 ? ` (${lines.length})` : ""}
            </span>
            {lines.length > 0 ? (
              <button
                type="button"
                onClick={() => setLines([])}
                class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-subtle hover:text-red-400"
              >
                <X size={13} />
                Vaciar
              </button>
            ) : null}
          </div>

          <div class="min-h-0 flex-1 lg:overflow-y-auto">
            {computed.length === 0 ? (
              <div class="flex h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                <Icon size={22} class="text-faint" />
                <p class="text-sm text-muted">{copy.emptyTitle}</p>
                <p class="text-xs text-faint">Búscalos en el catálogo y haz clic para agregarlos.</p>
              </div>
            ) : (
              <div class="flex flex-col gap-2.5">
                {computed.map(({ line, delta, resulting, invalid }) => {
                  const p = line.product;
                  const u = unitShort[toUnit(p.unit)];
                  return (
                    <div key={p.id} class="flex flex-col gap-2.5 rounded-lg border border-border bg-panel-2 p-3">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <div class="truncate text-[13px]" title={`${codeOf(p)} · ${p.name}`}>
                            <span class="font-semibold tabular-nums text-fg">{codeOf(p)}</span>
                            <span class="text-faint"> · </span>
                            <span class="text-muted">{p.name}</span>
                          </div>
                          {p.description ? (
                            <div class="truncate text-[11px] text-muted" title={p.description}>
                              {p.description}
                            </div>
                          ) : null}
                          <div class="truncate text-[11px] text-faint">
                            Stock actual: {formatNumber(p.quantity)} {u}
                          </div>
                        </div>
                        <button
                          type="button"
                          title="Quitar de la lista"
                          aria-label="Quitar de la lista"
                          onClick={() => removeLine(p.id)}
                          class="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-red-400"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <div class="flex items-center rounded-lg border border-border bg-panel">
                            <button
                              type="button"
                              aria-label="Restar una unidad"
                              onClick={() => stepAmount(p.id, -1)}
                              class="flex h-8 w-8 items-center justify-center rounded-l-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                            >
                              <Minus size={14} />
                            </button>
                            {/* input propio: el de Field trae alto y padding fijos que no encajan en el stepper */}
                            <input
                              type="number"
                              min="0"
                              step="any"
                              aria-label={`${copy.amountLabel} (${u})`}
                              value={line.amount}
                              onInput={(e) => updateLine(p.id, (e.target as HTMLInputElement).value)}
                              class={cn(
                                "h-8 w-20 border-x border-border bg-transparent px-1 text-center text-sm tabular-nums",
                                "text-fg focus:outline-none",
                                // sin flechitas nativas: el stepper ya tiene sus botones
                                "[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                                invalid ? "text-red-400" : "",
                              )}
                            />
                            <button
                              type="button"
                              aria-label="Sumar una unidad"
                              onClick={() => stepAmount(p.id, 1)}
                              class="flex h-8 w-8 items-center justify-center rounded-r-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                          <span class="text-[11px] text-faint">{u}</span>
                        </div>

                        <div class="text-right">
                          <div
                            class={cn(
                              "text-sm font-semibold tabular-nums",
                              invalid
                                ? "text-red-400"
                                : delta > 0
                                  ? "text-emerald-400"
                                  : delta < 0
                                    ? "text-red-400"
                                    : "text-muted",
                            )}
                          >
                            {invalid ? "—" : `${delta > 0 ? "+" : ""}${formatNumber(delta)} ${u}`}
                          </div>
                          <div class="text-[11px] tabular-nums text-faint">
                            {invalid ? "Cantidad inválida" : `Queda en ${formatNumber(resulting)} ${u}`}
                          </div>
                        </div>
                      </div>

                      <p class="text-[11px] text-faint">
                        {copy.amountLabel}
                        {type === "adjustment" && !invalid && delta === 0
                          ? " · sin diferencia con el stock actual"
                          : ""}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Nota + resumen */}
          <div class="flex shrink-0 flex-col gap-3 border-t border-border pt-3">
            <Field label="Nota">
              <Textarea
                value={note}
                onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                placeholder={copy.hint}
              />
            </Field>

            <div class="flex items-center justify-between rounded-xl border border-border bg-panel-2 px-4 py-3 text-sm">
              <span class="text-muted">
                {type === "in" ? "Total que ingresa" : "Diferencia neta"}
                {lines.length > 0 ? <span class="text-faint"> · {lines.length} producto(s)</span> : null}
              </span>
              <span
                class={cn(
                  "font-semibold tabular-nums",
                  netDelta > 0 ? "text-emerald-400" : netDelta < 0 ? "text-red-400" : "text-muted",
                )}
              >
                {netDelta > 0 ? "+" : ""}
                {formatNumber(netDelta)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
}
