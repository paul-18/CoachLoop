export type EntryUnit = "lb" | "kg" | "km" | "m" | "min" | "s" | "cm" | "in";

export type DecimalEntry =
  | { ok: true; raw: string; value: number | null }
  | { ok: false; message: string };

const UNIT_NAMES: Record<string, EntryUnit> = {
  lb: "lb", lbs: "lb", kg: "kg", kgs: "kg", km: "km", m: "m", min: "min", mins: "min",
  s: "s", sec: "s", secs: "s", cm: "cm", in: "in",
};

/** Reads typed or pasted number text without ever changing what it means.
 * A comma is a decimal mark (92,5) unless it could be a thousands mark (1,000). */
export function readDecimalEntry(input: string, unit?: EntryUnit): DecimalEntry {
  let text = input.trim();
  const suffix = /^(.*\d[.,]?)\s*([a-z]+)$/i.exec(text);
  if (suffix) {
    const typed = UNIT_NAMES[suffix[2]!.toLowerCase()];
    if (typed) {
      if (typed !== unit) {
        return { ok: false, message: unit
          ? `This box is in ${unit}, so ${text} was not entered. Convert it to ${unit} first.`
          : `Enter the number without a unit. ${text} was not entered.` };
      }
      text = suffix[1]!;
    }
  }
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(text) && !/^-?0,/.test(text)) {
    return { ok: false, message: `${text} could mean two different numbers. Type it without the comma, such as ${text.replaceAll(",", "")}.` };
  }
  if (!/^-?\d*[.,]?\d*$/.test(text)) return { ok: false, message: "Use digits only, such as 92.5. Nothing was changed." };
  const normal = text.replace(",", ".");
  if (normal === "" || normal === "." || normal === "-" || normal === "-.") return { ok: true, raw: text, value: null };
  return { ok: true, raw: text, value: Number(normal) };
}
