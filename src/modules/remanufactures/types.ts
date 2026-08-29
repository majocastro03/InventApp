import type { Remanufacture, RemanufactureMaterial } from "@/shared/db/schema";

export interface RemanufactureView extends Remanufacture {
  baseProductName: string | null;
  /** Descripción del producto base: el cliente distingue las piezas por ella. */
  baseProductDescription: string | null;
  materials: RemanufactureMaterial[];
}

export interface RemanufactureStats {
  total: number;
  inProcess: number;
  totalInvested: number;
  totalLabor: number;
}
