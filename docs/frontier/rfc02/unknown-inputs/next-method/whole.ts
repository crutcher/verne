// Scoring check for either pass. Ask AnTT to remove the fuel-success
// premise from a generated measured theorem. Refuse any uncovered leaf.
import { readFileSync, writeFileSync } from "node:fs";
import { group, part, show, terms, text, type Term } from "../../plain-rattle/tools/plain";

function witness(tree: Term[]): string {
  const [k,b,l,r] = tree;
  if (k === "some" && tree.length === 2) return "(" + show(b!) + ", refl)";
  if (k !== "cond" || tree.length !== 4) throw Error("needs a fuel bound at " + text(tree).slice(0, 90));
  return "(choose_total " + show(b!) + " " + show(l!) + " " + show(r!) + " " +
    witness(group(l!)) + " " + witness(group(r!)) + ")";
}

export function complete(source: string, mod: string) {
  const tree = terms(part(source, /^plain f .+? = (.+)$/m));
  const proof = witness(tree);
  const params = part(source, /^abbrev pub plain : ℕ → (.+) → Option /m);
  const variables = part(source, /^plain f (.+?) =/m);
  const env = part(source, /^pub measured : \(f : ℕ\) (.+) \(z : /m);
  const names = part(source, /^measured f (.+) z eq =/m);
  const type = part(source, /^abbrev pub plain : .+ → Option (\w+)$/m);
  const output = part(source, /^pub measured .+\n +→ plain f .+ ≡ some z → (.+)$/m)
    .replace("moves f ", "moves 0 ").replace(") z (moved", ") (answer " + variables + ") (moved");
  const imports = source.split("\n").filter(l => l === "use julia.State as S" || l.startsWith("from ") && !l.startsWith("from std.Bool "));
  imports.push("from std.Bool use Bool, cond, true, false");
  imports.push("from unknown." + mod + " use plain, moves, measured, Post" +
    (type === "Answer" ? ", Answer, " + [...source.matchAll(/^  (\w+) : .*→ Answer$/gm)].map(m => m[1]).join(", ") : ""));
  return `-- Instantiated from the measured theorem. Each branch has a result.
${imports.join("\n")}

abbrev pub Total : Option ${type} → Type 0
Total o = (v : ${type}) × (o ≡ some v)

abbrev pub choose_total : (b : Bool) (x y : Option ${type}) → Total x → Total y → Total (cond b x y)
choose_total true x y l r = l
choose_total false x y l r = r

abbrev pub total : ${params} → Total (plain 0 ${variables})
total ${variables} = ${proof}

abbrev pub answer : ${params} → ${type}
answer ${variables} = (total ${variables}).0

pub whole : ${env} → ${output}
whole ${names} = measured 0 ${names} (answer ${variables}) (total ${variables}).1
`;
}

if (import.meta.main) {
  const mod = process.argv[2] ?? "Candidate";
  const read = (name: string) => readFileSync("src/" + name + ".antt", "utf8");
  const code = complete(read(mod), mod);
  writeFileSync("src/Whole.antt", code);
  if (!read("Lib").includes("pub mod Whole\n")) writeFileSync("src/Lib.antt", read("Lib") + "pub mod Whole\n");
}
