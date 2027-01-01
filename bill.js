// Returns what each person pays.
export function split(total, people) {
  const share = total / people;
  return Array(people).fill(share);
}
