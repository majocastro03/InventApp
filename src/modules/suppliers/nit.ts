// Factores oficiales de la DIAN para el dígito de verificación (de derecha a izquierda).
const WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/**
 * Calcula el dígito de verificación (DV) de un NIT colombiano según la fórmula de la DIAN.
 * Devuelve null si el número está vacío o excede la longitud admitida (15 dígitos).
 */
export function nitVerificationDigit(nit: string): number | null {
  const digits = nit.replace(/\D/g, "");
  if (!digits || digits.length > WEIGHTS.length) return null;

  const reversed = digits.split("").reverse();
  let sum = 0;
  for (let i = 0; i < reversed.length; i++) {
    sum += Number(reversed[i]) * WEIGHTS[i];
  }

  const mod = sum % 11;
  return mod > 1 ? 11 - mod : mod;
}
