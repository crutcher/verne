// Run this on a scratch project created by prepare.ts.
import { readFileSync, readdirSync } from "node:fs";
import { partial, proveRank, verify } from "./verify";
import { generate } from "./rank";
import { complete } from "../../unknown-inputs/next-method/whole";

const stage = process.argv[2]!;
const scope = process.argv[3] ?? "draw";
const src = (mod: string) => readFileSync(stage+"/src/"+mod+".antt", "utf8");
if (scope === "draw") {
  // Keep the scorer's module name and zero-visit case. Only the missing
  // loop witness takes this fallback. A guarded theorem cannot score here.
  const source = src("Candidate");
  let code: string;
  if (/^plain f .* = .*from[0-9]/m.test(source)) {
    const proposal = generate(source, "Candidate");
    if (proposal.claim !== "whole") throw Error("An additional condition is needed");
    code = proposal.code;
  } else {
    code = complete(source, "Candidate");
  }
  if (!/^pub whole : /m.test(code)) throw Error("Missing whole theorem");
  verify(stage, "Whole", code);
  console.log("Whole.whole checked");
} else if (scope === "study") {
  // Use the original directory as the sampling frame, excluding every
  // scratch file. Read all modules, including the nested and internal ones.
  const dir = import.meta.dir+"/../../unknown-inputs/src";
  const score = {whole: 0, when_small: 0, unknown: 0};
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".antt")) continue;
    const original = readFileSync(dir+"/"+file, "utf8");
    if (!/^plain f .* = .*from[0-9]/m.test(original)) continue;
    const mod = file.slice(0,-5);
    if (src(mod) !== original) throw Error("Different copy of "+mod);
    try {
      const r = proveRank(stage, mod);
      if (r.claim === "whole") score.whole++;
      else if (r.claim === "when_small") score.when_small++;
      else throw Error("Unrecognised claim");
      console.log(r.theorem, r.kind, r.budget);
    } catch (err) {
      score.unknown++;
      console.log(mod, "unknown", String(err));
      try { console.log(partial(stage, mod).message); }
      catch (e) { console.log("No immediate exit proof.", String(e)); }
    }
  }
  console.log(score);
} else if (scope === "laws") {
  for (const name of ["Cut", "Search", "Pair", "Cycles", "Repeat"]) {
    verify(stage, name, readFileSync(import.meta.dir+"/src/"+name+".antt","utf8"));
    console.log(name, "checked");
  }
} else throw Error("Expected draw, study or laws");
