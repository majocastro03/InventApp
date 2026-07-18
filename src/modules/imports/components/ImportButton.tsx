import { useState } from "preact/hooks";
import { Upload } from "lucide-preact";
import { Button } from "@/shared/components/ui/Button";
import { ImportModal } from "./ImportModal";
import type { EntityImporter } from "../types";

interface ImportButtonProps {
  importer: EntityImporter;
  /** Se llama tras una importación exitosa (recarga la lista). */
  onImported: () => void;
}

/** Botón "Importar" reutilizable que abre el modal de carga masiva. */
export function ImportButton({ importer, onImported }: ImportButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Upload size={16} />
        Importar
      </Button>
      <ImportModal open={open} onClose={() => setOpen(false)} importer={importer} onImported={onImported} />
    </>
  );
}
