import type { Remanufacture, RemanufactureMaterial } from "@/shared/db/schema";

export interface RemanufactureView extends Remanufacture {
  baseProductName: string | null;
  materials: RemanufactureMaterial[];
}

export interface RemanufactureStats {
  total: number;
  inProcess: number;
  totalInvested: number;
  totalLabor: number;
}
