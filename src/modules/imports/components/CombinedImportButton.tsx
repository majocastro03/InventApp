import { useState } from "preact/hooks";
import { Upload } from "lucide-preact";
import { Button } from "@/shared/components/ui/Button";
import { CombinedImportModal } from "./CombinedImportModal";

interface CombinedImportButtonProps {
  /** Se llama tras una importación exitosa (recarga los datos). */
  onImported: () => void;
}

/** Botón "Importar desde Excel" que abre el modal de importación combinada (todas las entidades). */
export function CombinedImportButton({ onImported }: CombinedImportButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Upload size={16} />
        Importar desde Excel
      </Button>
      <CombinedImportModal open={open} onClose={() => setOpen(false)} onImported={onImported} />
    </>
  );
}
