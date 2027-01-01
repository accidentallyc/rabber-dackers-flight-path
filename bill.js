// Returns what each person pays, in cents.
export function split(total, people) {
  const share = Math.floor(total / people);
  const leftover = total % people;
  return Array.from({ length: people }, (_, i) => i < leftover ? share + 1 : share);
}
