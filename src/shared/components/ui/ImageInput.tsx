import { useRef, useState } from "preact/hooks";
import { ImagePlus, Trash2 } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

interface ImageInputProps {
  /** Imagen actual como data URL (base64) o null. */
  value: string | null;
  /** Devuelve la nueva imagen (data URL) o null al quitarla. */
  onChange: (dataUrl: string | null) => void;
  /** Lado máximo en píxeles al que se redimensiona la imagen. */
  maxSize?: number;
  /** Relación de aspecto del preview. */
  shape?: "square" | "wide";
  /** Texto de ayuda bajo el control. */
  hint?: string;
  class?: string;
}

/**
 * Redimensiona el archivo elegido a un lado máximo y lo entrega como data URL
 * base64 (JPEG). Se guarda directo en la BD, así funciona igual en navegador
 * (sql.js) y escritorio (Tauri) sin permisos de sistema de archivos.
 */
function fileToResizedDataUrl(file: File, maxSize: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("No se pudo procesar la imagen"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function ImageInput({ value, onChange, maxSize = 320, shape = "square", hint, class: className }: ImageInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = () => inputRef.current?.click();

  const handleFile = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToResizedDataUrl(file, maxSize);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la imagen");
    } finally {
      // permite volver a elegir el mismo archivo
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div class={cn("flex items-center gap-3", className)}>
      <button
        type="button"
        onClick={pick}
        class={cn(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-panel-2 text-faint transition-colors hover:border-accent hover:text-accent",
          shape === "square" ? "h-20 w-20" : "h-20 w-32",
        )}
        title={value ? "Cambiar imagen" : "Subir imagen"}
      >
        {value ? (
          <img src={value} alt="Vista previa" class="h-full w-full object-contain" />
        ) : (
          <ImagePlus size={22} />
        )}
      </button>

      <div class="flex flex-col gap-1.5">
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={pick}
            class="rounded-md border border-border bg-panel-2 px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-subtle"
          >
            {value ? "Cambiar" : "Subir imagen"}
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              class="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:text-red-400"
            >
              <Trash2 size={14} />
              Quitar
            </button>
          ) : null}
        </div>
        {error ? (
          <span class="text-xs text-red-400">{error}</span>
        ) : hint ? (
          <span class="text-xs text-faint">{hint}</span>
        ) : null}
      </div>

      <input ref={inputRef} type="file" accept="image/*" class="hidden" onChange={handleFile} />
    </div>
  );
}
