import { Printer } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Barcode } from "@/shared/components/Barcode";
import { formatCurrency } from "@/shared/utils/format";
import type { ProductView } from "../types";

interface PrintLabelModalProps {
  open: boolean;
  onClose: () => void;
  product: ProductView | null;
}

export function PrintLabelModal({ open, onClose, product }: PrintLabelModalProps) {
  if (!product) return null;
  const code = product.internalCode || product.manualCode || `INV-${String(product.id).padStart(5, "0")}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Etiqueta de identificación"
      subtitle="Código interno para impresión"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={() => window.print()}>
            <Printer size={16} />
            Imprimir
          </Button>
        </>
      }
    >
      <div class="print-area flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-white px-6 py-5 text-center text-black">
        <div class="text-sm font-semibold leading-tight">{product.name}</div>
        {product.description ? (
          <div class="text-xs leading-tight text-neutral-700">{product.description}</div>
        ) : null}
        {product.brandName ? <div class="text-xs text-neutral-600">{product.brandName}</div> : null}
        <Barcode value={code} height={60} />
        <div class="font-mono text-base font-bold tracking-widest">{code}</div>
        <div class="flex w-full items-center justify-between border-t border-neutral-300 pt-2 text-xs text-neutral-700">
          <span>Estante: {product.shelfLocation || "—"}</span>
          <span>{formatCurrency(product.price)}</span>
        </div>
      </div>
    </Modal>
  );
}
