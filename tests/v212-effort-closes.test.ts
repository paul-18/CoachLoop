import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inflateSync } from "node:zlib";

test("v212: the iPhone icon is green right to its edges", () => {
  const png = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));
  const chunk = (name: string) => {
    const at = png.indexOf(Buffer.from(name));
    return png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4));
  };
  const palette = chunk("PLTE"), rows = inflateSync(chunk("IDAT")), width = 181;
  assert.equal(rows.length, 180 * width);
  const colour = (x: number, y: number) => {
    assert.equal(rows[y * width], 0, "rows are stored unfiltered");
    const index = rows[y * width + 1 + x]!;
    return palette.subarray(index * 3, index * 3 + 3).toString("hex");
  };
  for (let i = 0; i < 180; i += 1) for (const [x, y] of [[i, 0], [i, 179], [0, i], [179, i]] as const) assert.equal(colour(x, y), "c6ff4a");
  assert.equal(colour(90, 90), "11140d");
});
