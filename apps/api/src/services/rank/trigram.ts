function buildTrigrams(input: string): Set<string> {
  const padded = `  ${input.toLowerCase().replace(/\s+/g, ' ').trim()} `;
  const set = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i++) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

export function trigramSimilarity(a: string, b: string): number {
  if (!a.trim() || !b.trim()) return 0;
  const setA = buildTrigrams(a);
  const setB = buildTrigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let overlap = 0;
  for (const tri of setA) {
    if (setB.has(tri)) overlap++;
  }
  const union = setA.size + setB.size - overlap;
  return union === 0 ? 0 : overlap / union;
}
