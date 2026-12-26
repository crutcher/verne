// Try a previously generated word loop in another image. Only the proof
// is copied. Importing the same function lets both clients use the same
// arithmetic proof. AnTT must check every move against the new image.
import { readFileSync } from "node:fs";
import { fun, heads, imageName, method, mod, number, replay } from "./input";
import { fail } from "./terms";

export function build() {
  if (!replay || !/^[A-Z]\w*$/.test(replay) || replay === mod || !method.startsWith("method_at image "))
    fail("--replay needs a different generated module and a method in an image");
  const old = readFileSync(import.meta.dir + "/src/" + replay + ".antt", "utf8");
  const start = old.indexOf("-- The plain function.");
  const end = old.indexOf("-- The caller's observation");
  const id = /start_in image (\d+) \[/.exec(old)?.[1];
  if (!id || !old.startsWith("-- Written by flatten.ts from the lowered code of `" + fun + "`") ||
      start < 0 || end < start || !heads.length || old.includes("data Answer"))
    fail("expected a generated word loop for the same function");
  const imports = old.slice(old.indexOf("\n") + 1, start)
    .replace(/^from unknown\.\w+ use image$/m, "from unknown." + imageName + " use image");
  const names = ["plain", "moves", ...heads.flatMap(n => ["from" + n, "ticks" + n])];
  const proof = old.slice(end)
    .replace(new RegExp("(fn|named|start_in image) " + id + "\\b", "g"), "$1 " + number)
    .replace(/method_at image \d+/g, method);
  const needed = /\bOption\b/.test(proof) ? imports : imports.replace("from std.Option use Option, ", "from std.Option use ");
  return needed.trimEnd() + "\nfrom unknown." + replay + " use " + names.join(", ") + "\n\n" + proof;
}
