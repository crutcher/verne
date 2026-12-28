// Write DirectImage.antt from the listings of the ordered kernel, with the decoder of ../../native-sum. Encodings that aren't in its
// Intel.antt come from meaning/ScalarIntel.antt.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decode } from "../../native-sum/capture/decode";

export function decodeDirect(dir: string, output: string) {
  decode(dir, output);
  const extra = readFileSync(join(import.meta.dir, "../meaning/ScalarIntel.antt"), "utf8");
  const names = new Set(Array.from(extra.matchAll(/^abbrev pub (x\w+) :/gm), m => m[1]));
  const data = readFileSync(output, "utf8")
    .replace("capture/decode.ts", "capture/direct.ts")
    .replaceAll("[  ]", "[]")
    .replace("use openbase.Intel as I", "use openbase.Intel as I\nuse openbase.ScalarIntel as S")
    .replace(/I\.(x\w+)/g, (full, name) => names.has(name) ? "S." + name : full);
  writeFileSync(output, data);
}

if (import.meta.main) decodeDirect(Bun.argv[2], Bun.argv[3]);
