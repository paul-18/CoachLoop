export const exerciseKey = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const aliasLookupCache = new WeakMap<Record<string, string>, Map<string, string>>();

function aliasLookupFor(aliases: Record<string, string>): Map<string, string> {
  const cached = aliasLookupCache.get(aliases);
  if (cached) return cached;
  const lookup = new Map(Object.entries(aliases).map(([alias, target]) => [exerciseKey(alias), target.trim()]));
  aliasLookupCache.set(aliases, lookup);
  return lookup;
}

/** Resolve aliases by their normalized form, including a short alias chain, before grouping records or charts. */
export const canonicalExerciseName = (name: string, aliases: Record<string, string> = {}) => {
  const lookup = aliasLookupFor(aliases);
  let canonical = name.trim();
  const seen = new Set<string>();
  while (canonical && !seen.has(exerciseKey(canonical))) {
    seen.add(exerciseKey(canonical));
    const next = lookup.get(exerciseKey(canonical));
    if (!next || exerciseKey(next) === exerciseKey(canonical)) break;
    canonical = next;
  }
  return canonical;
};
export const exerciseIdentity = (name: string, aliases: Record<string, string> = {}) =>
  exerciseKey(canonicalExerciseName(name, aliases));

