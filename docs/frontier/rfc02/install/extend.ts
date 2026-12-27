// Keep all four old lists, including method objects, as literal prefixes.
// Only commas and comments are outside the comparison. Never re-export
// the old program with a newer exporter.
import { readFileSync } from "node:fs";
import { entries, registry } from "./image";

export const lists = ["declarations", "modules", "objects", "events"];
export function items(image: string, name: string) {
  const body = image.split("\n" + name + " = [\n")[1]?.split("\n]")[0];
  if (!body) throw Error("missing list " + name);
  return body.split("\n").map(line => line.trim().replace(/,? +-- .*/, "").replace(/,$/, ""));
}

export function checkPrefix(old: string, image: string) {
  for (const name of lists) {
    const before = items(old, name), after = items(image, name);
    const i = before.findIndex((s,i) => after[i] !== s);
    if (i >= 0) throw Error(`changed ${name} entry ${i}`);
  }
  // Check the targets of the old references too, including body text.
  for (const [, block] of old.matchAll(/^(abbrev \S+ : S\.Method\n[\s\S]*?)(?=\n\n)/gm))
    if (!image.includes(block! + "\n\n")) throw Error("changed " + block!.split("\n")[0]);
}

function append(image: string, name: string, rows: string[]) {
  if (!rows.length) return image;
  const n = items(image, name).length;
  const start = image.indexOf("\n" + name + " = [\n");
  const end = image.indexOf("\n]", start);
  const head = image.slice(0, end).replace(/(  -- [^\n]+)?$/, ",$1");
  return head + "\n" + rows.map((s,i) => `  ${s}${i+1 < rows.length ? "," : ""}  -- ${n+i}`).join("\n") + image.slice(end);
}

export function extend(old: string, list: string, work: string, types: string) {
  const read = (name: string) => readFileSync(work + "/" + name, "utf8");
  const incoming = read("methods").trim();
  const decls = [...incoming.matchAll(/^abbrev (\S+) : S\.Method$/gm)].map(m => m[1]!);
  if (!decls.length) throw Error("no exported method");
  const exists = decls.find(d => old.includes("\nabbrev " + d + " : S.Method\n"));
  if (exists) {
    // The image may already have the exact Base body, with no machine
    // case for it. Do not install another copy or create a new world.
    const body = entries(old).bodies.get(exists);
    const code = incoming.split("    code = [\n")[1]?.split("\n    ];")[0]?.split("\n")
      .map(line => line.trim().replace(/,? +-- \d+$/, ""));
    if (!body || body.home !== 1 || decls.length !== 1 || code?.join("\n") !== body.code.join("\n"))
      throw Error("different declaration already present: " + exists);
    let method = registry(old, list).methods.find(m => m.decl === exists && m.types === types);
    if (!method) {
      list += `Added${body.event}\tadded_${body.event}\t${types}\t${exists}\n`;
      method = registry(old, list).methods.at(-1)!;
    }
    return { image: old, list, method };
  }
  const newNames: string[] = [];
  for (const block of read("names").trim().split(/\n+(?=abbrev )/)) {
    const [header, term, extra] = block.split("\n");
    if (!term || extra || !header?.startsWith("abbrev ")) throw Error("unsupported abbreviation " + header);
    const prefix = "\nabbrev " + header.split(" ")[1] + " : ";
    if (!old.includes(prefix)) newNames.push(block);
    else if (!old.includes("\n" + term + "\n")) throw Error("name collision at " + header);
  }
  let image = old.replace("\nabbrev declarations :", () => "\n" + newNames.join("\n\n") + "\n\nabbrev declarations :")
    .replace("\nabbrev events :", () => "\n" + incoming + "\n\nabbrev events :");
  const rows = new Map(lists.map(k => [k, [] as string[]]));
  for (const line of read("delta").trim().split("\n")) {
    const [kind, data, name, fn] = line.split("\t");
    if (kind === "binding" || kind === "intrinsic") {
      const value = kind === "binding" ? `struct ${fn} empty` : `bits IntrinsicFunction ${fn}`;
      const binding = `means ${data} ${name} (constant (some (${value})))`;
      if (!items(old, "events").includes(binding)) {
        if (old.includes(`\n  means ${data} ${name} `)) throw Error("changing an old binding " + name);
        rows.get("events")!.push(binding);
      }
    } else rows.get(kind!)!.push(data!);
  }
  for (const [key, values] of rows) image = append(image, key, values);
  checkPrefix(old, image);
  const { bodies } = entries(image);
  for (const [i, decl] of decls.entries()) {
    const m = bodies.get(decl);
    if (!m) throw Error("no body for " + decl);
    const args = i ? "i".repeat(m.arity) : types;
    list += `Added${m.event}\tadded_${m.event}\t${args}\t${decl}\n`;
  }
  const r = registry(image, list);
  return { image, list, method: r.methods.find(m => m.decl === decls[0])! };
}
