import type { ComponentChildren, RefObject } from "preact";
import { createPortal } from "preact/compat";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

/**
 * Lista desplegable que se **sobrepone** al contenido en vez de empujarlo.
 *
 * Se dibuja con un portal en `document.body` y posición `fixed` calculada desde el
 * disparador. Es la única forma que no se recorta: el cuerpo de los modales tiene
 * `overflow-y-auto` y su fondo un `backdrop-blur`, que crea bloque contenedor para los
 * elementos `fixed`; cualquier panel dibujado dentro del árbol quedaría cortado.
 *
 * Se reposiciona al hacer scroll (en la ventana o en un contenedor interno) y al
 * cambiar el tamaño, y se abre hacia arriba cuando abajo no cabe.
 */

/** Separación entre el disparador y el panel. */
const GAP = 4;
/** Margen mínimo contra el borde de la ventana. */
const MARGIN = 8;
/** Si abajo queda menos que esto y arriba hay más, el panel se abre hacia arriba. */
const MIN_SPACE = 200;

interface Position {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

interface DropdownPanelProps<T extends HTMLElement> {
  /** Elemento sobre el que se alinea el panel (el disparador del selector). */
  anchorRef: RefObject<T>;
  open: boolean;
  onClose: () => void;
  children: ComponentChildren;
}

export function DropdownPanel<T extends HTMLElement>({
  anchorRef,
  open,
  onClose,
  children,
}: DropdownPanelProps<T>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Position | null>(null);

  const measure = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - GAP - MARGIN;
    const above = r.top - GAP - MARGIN;
    const up = below < MIN_SPACE && above > below;
    setPos({
      left: r.left,
      width: r.width,
      ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
      maxHeight: Math.max(140, Math.min(320, up ? above : below)),
    });
  }, [anchorRef]);

  // Antes de pintar, para que el panel no aparezca un frame en la posición vieja.
  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;

    const reposition = () => measure();
    // En captura: así también llegan los scroll de contenedores internos (cuerpo del modal).
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      onClose();
    };
    // En captura y cortando la propagación: con la lista abierta, Escape la cierra a ella
    // y no al modal que la contiene.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);

    return () => {
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, measure, onClose, anchorRef]);

  if (!open || !pos) return null;

  return createPortal(
    <div
      ref={panelRef}
      class="fixed z-[60] flex flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-2xl"
      style={{
        left: `${pos.left}px`,
        width: `${pos.width}px`,
        maxHeight: `${pos.maxHeight}px`,
        ...(pos.top != null ? { top: `${pos.top}px` } : { bottom: `${pos.bottom}px` }),
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
