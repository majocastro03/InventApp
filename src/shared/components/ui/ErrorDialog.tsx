import { useState } from "preact/hooks";
import { AlertTriangle, Copy, Check } from "lucide-preact";
import { Modal } from "./Modal";
import { Button } from "./Button";

interface ErrorDialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Resumen legible para el usuario. */
  message?: string;
  /** Detalle técnico completo (se muestra en un bloque desplazable y se puede copiar). */
  detail?: string;
}

/** Copia texto al portapapeles, con respaldo para entornos sin clipboard API. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* intentamos el respaldo */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Diálogo para mostrar errores largos con resumen, detalle desplazable y botón de copiar. */
export function ErrorDialog({ open, onClose, title = "Ocurrió un error", message, detail }: ErrorDialogProps) {
  const [copied, setCopied] = useState(false);

  const fullText = [title, message, detail].filter(Boolean).join("\n\n");

  const copy = async () => {
    const ok = await copyText(detail || fullText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span class="flex items-center gap-2">
          <AlertTriangle size={18} class="shrink-0 text-red-400" />
          {title}
        </span>
      }
      size="sm"
      footer={
        <>
          {detail ? (
            <Button variant="secondary" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copiado" : "Copiar error"}
            </Button>
          ) : null}
          <Button onClick={onClose}>Cerrar</Button>
        </>
      }
    >
      <div class="flex flex-col gap-3">
        {message ? <p class="text-sm text-muted">{message}</p> : null}
        {detail ? (
          <pre class="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-panel-2 p-3 text-xs text-fg">
            {detail}
          </pre>
        ) : null}
      </div>
    </Modal>
  );
}
