/** Removes files the app can download again: exercise drawings and caches of versions older than the running one.
 * The log, recovery copies, this version and a waiting newer version are never touched. */
export async function clearRedownloadableFiles(release: string | null | undefined): Promise<number> {
  if (typeof caches === "undefined") return 0;
  const match = /^(.*:)(\d{5}):[0-9a-f]{20}$/.exec(release ?? "");
  if (!match) return 0;
  const [, prefix, version] = match;
  const removable = (await caches.keys()).filter((name) => {
    if (!name.startsWith(prefix)) return false;
    const rest = name.slice(prefix.length);
    if (rest.startsWith("exercise-art-")) return true;
    const tag = /^(\d{5}):[0-9a-f]{20}$/.exec(rest)?.[1];
    return tag !== undefined && tag < version;
  });
  return (await Promise.all(removable.map((name) => caches.delete(name)))).filter(Boolean).length;
}
