// Load each exported Julia image once. Only dispatch may be used for the
// draw. Do not import the specialiser here.
import { appendFileSync, copyFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { encoder, run } from "./prepare";

export const images: Record<string, string> = {};
for (const [folder, prefix] of [
  ["unknown-inputs", ""], ["definition", "Def"], ["base-compiled/words", "Words"], ["stackless/basis", "Stack"],
]) {
  const src = resolve(import.meta.dir, "..", folder, "src");
  for (const file of readdirSync(src).sort()) {
    if (file.endsWith("Image.antt")) images[prefix + file.slice(0, -10)] = resolve(src, file);
  }
}

export function encodeImages(keys = Object.keys(images), fixed = false) {
  const dir = encoder();
  for (const key of keys) {
    const name = key + "Image";
    copyFileSync(images[key], dir + "/src/" + name + ".antt");
    appendFileSync(dir + "/src/Lib.antt", "pub mod " + name + "\npub mod Boot" + key + "\n");
    const src = "src/Boot" + key + ".antt";
    writeFileSync(dir + "/" + src, `from std.List use []
from julia.Run use booted
from julia.State use bits
use julia.Known as K
use own.${name}
from machine.Core use V
from own.Encode use encodeState

abbrev pub boot : V
boot = encodeState (booted ${name}.image (bits K.Int64 0) ${fixed ? name + ".fixed" : "[]"})
`);
    const result = run(dir, process.env.ANTT ?? "antt", "nf", "-j", "1", "--process-memory", "4GiB",
      "--shared", "--whole", src, "boot");
    writeFileSync(dir + "/work/" + key, result + "\n");
    console.error("Encoded", key, result.length);
  }
  return dir + "/work";
}

if (import.meta.main) console.log(encodeImages());
