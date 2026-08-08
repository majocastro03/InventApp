/**
 * Búsqueda por palabras sobre varios campos a la vez.
 *
 * Los campos se concatenan en un solo texto, así que un término puede repartirse entre
 * ellos: buscar "manguera hidráulica 3/4" encuentra el producto cuyo **nombre** es
 * "Manguera hidráulica" y cuya **descripción** dice "3/4 pulgada", algo que no pasaba
 * cuando cada campo se comparaba por separado.
 */

/** Palabras del término de búsqueda, en minúscula y sin espacios de más. */
export function searchTerms(search: string): string[] {
  return search.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

/** True si **todas** las palabras aparecen en el conjunto de campos (en cualquier orden). */
export function matchesTerms(terms: string[], ...fields: (string | null | undefined)[]): boolean {
  if (terms.length === 0) return true;
  const haystack = fields
    .filter((f): f is string => !!f)
    .join(" ")
    .toLowerCase();
  return terms.every((t) => haystack.includes(t));
}
