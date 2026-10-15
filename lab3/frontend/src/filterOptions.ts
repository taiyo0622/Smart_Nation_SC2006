/** Collection filters expose only values represented in their declared scope.
 * Creation selectors must not use this helper: users need to create new categories.
 * Callers apply other active filters before supplying rows for faceted filtering. */
export function availableFilterOptions<T, V extends string>(
  rows: readonly T[],
  value: (row: T) => V,
  order: readonly V[],
): V[] {
  const available = new Set(rows.map(value));
  return order.filter((option) => available.has(option));
}
