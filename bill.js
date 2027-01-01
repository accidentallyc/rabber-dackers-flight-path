// Returns what each person pays, in cents.
export function split(total, people) {
  const share = Math.floor(total / people);
  const leftover = total % people;
  return Array.from({ length: people }, (_, i) => i < leftover ? share + 1 : share);
}

// Returns the total with a tip on top, in cents.
export function addTip(total, percent) {
  return total + Math.round(total * percent / 100);
}
