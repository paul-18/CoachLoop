/** A YouTube search for how a move is done. Only the move's name goes in the address. */
export function formVideoUrl(name: string): string {
  const move = name.trim().replace(/\s+/g, " ");
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(/\bform$/i.test(move) ? move : `${move} form`)}`;
}
