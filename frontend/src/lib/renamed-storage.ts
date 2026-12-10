/** Move an existing browser draft to its Tally key before reading it. */
export function readRenamedStorage(key: string, previousKey: string): string | null {
  const current = localStorage.getItem(key);
  if (current !== null) return current;
  const previous = localStorage.getItem(previousKey);
  if (previous !== null) {
    localStorage.setItem(key, previous);
    localStorage.removeItem(previousKey);
  }
  return previous;
}
