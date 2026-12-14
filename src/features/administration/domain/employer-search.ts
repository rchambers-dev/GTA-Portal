export type EmployerSearchChoice = {
  id: string;
  name: string;
};

/** Case-insensitive match anywhere in the employer name. An empty query returns every employer. */
export function filterEmployers(employers: EmployerSearchChoice[], query: string): EmployerSearchChoice[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return employers;
  return employers.filter((employer) => employer.name.toLowerCase().includes(needle));
}

export function employerHighlightIndex(current: number, count: number, direction: "up" | "down"): number {
  if (count <= 0) return 0;
  if (direction === "down") return Math.min(current + 1, count - 1);
  return Math.max(current - 1, 0);
}
