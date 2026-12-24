export const exerciseKey = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Looser than exerciseKey, for search and artwork only: also drops apostrophes and plural endings.
 * Never group history by this; distinct names may only be joined by the user. */
export const foldedName = (value: string) =>
  exerciseKey(value.replace(/['’`]/g, "")).split(" ").map((word) => word.length > 2 && word !== "abs" && /[^s]s$/.test(word) ? word.slice(0, -1) : word).join(" ");

/** Every word of the query in any order, or the whole query ignoring spaces ("pullup" finds Pull-Up). */
export function nameMatchesQuery(text: string, query: string): boolean {
  const wanted = foldedName(query);
  if (!wanted) return text.toLowerCase().includes(query.trim().toLowerCase());
  const folded = foldedName(text);
  const words = folded.split(" ");
  // A number must match whole, so "Day 1" does not find "Day 10".
  return wanted.split(" ").every((word) => /^\p{N}+$/u.test(word) ? words.includes(word) : folded.includes(word))
    || (!/\p{N}/u.test(wanted) && folded.replaceAll(" ", "").includes(wanted.replaceAll(" ", "")));
}

/** True when every query word starts a word of the name, so "row" ranks Barbell Row above Throw. */
export function nameStartsWithQuery(text: string, query: string): boolean {
  const words = foldedName(text).split(" ");
  const wanted = foldedName(query);
  return wanted.split(" ").every((part) => words.some((word) => word.startsWith(part))) || words.join("").startsWith(wanted.replaceAll(" ", ""));
}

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

