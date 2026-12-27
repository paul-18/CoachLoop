/** Why a planned workout was skipped. The first part is what is saved, so older logs and summaries keep matching; the second is what is shown. */
export const SKIP_REASONS = [
  ["Time / work / study", "No time"],
  ["Recovery / fatigue", "Tired"],
  ["Soreness / pain", "Sore or in pain"],
  ["Schedule changed", "Plans changed"],
  ["Weather / access", "Weather or gym closed"],
  ["Other", "Other"],
] as const;

/** The words you picked, with anything you added: "Tired: slept badly". Older free text stays as it is. */
export function skipReasonText(saved: string): string {
  const found = SKIP_REASONS.find(([reason]) => saved === reason || saved.startsWith(`${reason}: `));
  return found ? `${found[1]}${saved.slice(found[0].length)}` : saved;
}
