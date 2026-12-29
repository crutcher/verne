// Assemble a private AnTT project entirely from the pinned crate tree,
// this folder and the Rattle libraries. Never patch the checkout.
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { crates, types } from "./types";

const revision = "92cd401b1784fbfc40c6932d00aa5e62f86c83c1";
const root = resolve(import.meta.dir, "../../../..");
const rattle = resolve(process.env.RATTLE_ROOT ?? resolve(root, "../rattle"));
export const antt = process.env.ANTT ?? "antt";
export const project = mkdtempSync(resolve(process.env.EVAL_WORK ?? tmpdir(), "methods-"));
const src = project + "/src";
const repo = project;
mkdirSync(src);
console.log(project);

const read = (file: string) => readFileSync(file, "utf8");
if (!existsSync(rattle + "/antt/lib")) throw Error("Set RATTLE_ROOT to the Rattle checkout");
for (const command of [
  ["git", "-C", root, "archive", "--format=tar", "--output=" + project + "/tree.tar", revision, "crates"],
  ["tar", "-xf", project + "/tree.tar"],
]) {
  const result = Bun.spawnSync(command, { cwd: project, env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } });
  if (!result.success) throw Error(command[0] + " failed. Need the local Git object " + revision + "\n" + result.stderr);
}
const put = (name: string, contents: string) => writeFileSync(src + "/" + name + ".antt", contents);
const std = resolve(rattle, "antt/lib");
const generated = resolve(rattle, "rattle/logic/generated");
const mounts: Record<string, string> = {
  std, native: std + "/native", text: std + "/native-text", RattleGenerated: generated,
};
const deps: Record<string, string> = JSON.parse(read(generated + "/antt-project.json")).mounts;
for (const [name, dir] of Object.entries(deps)) mounts[name] = resolve(generated, dir);
writeFileSync(project + "/antt-project.json", JSON.stringify({
  name: "Rattle", mounts, "native-extensions": ["nat", "char", "string"],
}));
put("Lib", crates.map(c => "pub mod " + c + "\n").join(""));
for (const c of crates) {
  const dir = c === "core" || c === "std"
    ? resolve(rattle, "rattle/library", c)
    : ["verne", "math", "util", "rattle"].map(g => resolve(repo, "crates", g, c))
        .find(d => existsSync(d + "/specs"));
  if (!dir) throw Error("Cannot find crate " + c);
  cpSync(dir + "/specs", src + "/" + c + "/specs", { recursive: true });
  if (existsSync(dir + "/lemmas")) {
    cpSync(dir + "/lemmas", src + "/" + c + "/specs/Lemmas", { recursive: true });
  }
  const definitions = types(c, dir + "/src");
  if (definitions) put(c + "/types", definitions);
  put(c, "pub mod specs\n" + (definitions ? "pub mod types\n" : ""));
}

// Open one private definition for reduction, without changing its body.
appendFileSync(src + "/eval/specs/Unheld.antt", "\npub unfolding readHeads = (head_at)\n");

// Render source sites from the parsed bytes. Use the order in the spec
// and require an exact match between each constant and its pinned file.
const lower = repo + "/crates/verne/lower/";
const constants = read(lower + "src/prelude_text.rt");
const order = read(lower + "specs/PreludeText.antt").match(/^prelude = .+$/m)![0];
const parts = [...order.matchAll(/prelude_text-([A-Z0-9_]+)/g)].map(([, id]) => {
  const re = new RegExp("/// The bytes of `(crates/[^\n`]+)`\\.\npub const " + id + ": \\[u8; (\\d+)\\] = \\[([0-9, ]+)\\];");
  const [, path, size, bytes] = re.exec(constants) ?? [];
  if (!path || !bytes) throw Error("Missing prelude constant " + id);
  const part = readFileSync(resolve(repo, path));
  const ns = bytes.split(", ").map(Number);
  if (part.length !== Number(size) || ns.length !== part.length || ns.some((n, j) => n !== part[j])) {
    throw Error("Constant and file differ for " + path);
  }
  return part;
});
const text = Buffer.concat(parts).toString("latin1");
const pins = [...text.matchAll(/^#@ base\/([^:]+):(\d+)-[^\n]*\n/gm)].reverse();
export function location(site: string) {
  const at = Number(BigInt(site) - (1n << 60n));
  const pin = pins.find(p => p.index + p[0].length <= at);
  if (!pin || at >= text.length) throw Error("Unknown source offset " + at);
  const delta = text.slice(pin.index + pin[0].length, at).split("\n").length - 1;
  return pin[1] + " line " + (Number(pin[2]) + delta);
}
