// Try a previously generated word loop in another image. Only the proof
// is copied. Importing the same function lets both clients use the same
// arithmetic proof. AnTT must check every move against the new image.
import { readFileSync } from "node:fs";
import { bindings, fun, heads, imageName, method, mod, number, replay } from "./input";
import { fail } from "./terms";

export function build() {
  if (!replay || !/^[A-Z]\w*$/.test(replay) || replay === mod || !method.startsWith("method_at image "))
    fail("--replay needs a different source module and a method in an image");
  const old = readFileSync(import.meta.dir + "/src/" + replay + ".antt", "utf8");
  if (bindings !== undefined) return rebind(old, bindings);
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

// Reuse a proof whose loop, accumulator and callee facts come from imports.
// Change only module names on import lines. The new module must typecheck
// from scratch against its own imports. A client still states the contract.
function rebind(old: string, spec: string) {
  const names = new Map<string, string>();
  for (const pair of spec.split(",")) {
    const m = /^([A-Z]\w*)=([A-Z]\w*)$/.exec(pair);
    if (!m || names.has(m[1]!) || m[2] === mod)
      fail("give distinct module bindings with --bind Old=New,...");
    names.set(m[1]!, m[2]!);
  }
  const used = new Set<string>();
  const body = old.replace(/^-- Written by flatten\.ts .*\n/, "").replace(/^(from|use) unknown\.(\w+)(?= (?:use|as) )/gm, (line, keyword, source) => {
    if (!names.has(source)) return line;
    used.add(source);
    return keyword + " unknown." + names.get(source);
  });
  for (const name of names.keys()) if (!used.has(name)) fail("no import from " + name + " in " + replay);
  return "-- Replay of " + replay + " with " + spec + ".\n" + body;
}
