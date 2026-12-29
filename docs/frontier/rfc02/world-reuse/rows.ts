// Import each public proof with its original hypotheses. Generate a
// separate checked equation for every predicted card. Count a row once
// even if it has two proofs or needs a case split on its inputs.
export function families(rows: string): string {
  const names = new Set<string>();
  const forms: string[] = [];
  const blockedAbs: string[] = [];
  const blockedBang: string[] = [];
  const routes = new Map<string, number>();
  for (const m of rows.matchAll(/^pub ((?:row|extra)\d+) : (.+?) → observe base_process (.+) ≡\n  (.+)\n\1 (.*?) *= lift /gm)) {
    const [, id, hypotheses, call, obs, parameters] = m;
    if (names.has(call)) continue;
    names.add(call);
    const route = obs.match(/^\((\w+)/)![1]!;
    routes.set(route, (routes.get(route) ?? 0) + 1);
    const vars = hypotheses.split(" → ")[0]!;
    const args = Array.from(vars.matchAll(/\((\w+) : /g), v => v[1]).join(" ");
    const pats = call.includes("global main ") ? ["false false", "false true", "true false", "true true"] : [args];
    const abs = !call.includes('main (bytes "abs")');
    const bang = call.startsWith("base ") || !call.includes('main (bytes "!")');
    if (!abs) blockedAbs.push(id);
    if (!bang) blockedBang.push(id);
    const fit = "(refl, (refl, refl), (refl, refl))";
    const branch = (allowed: boolean) => allowed ? "λ h. " + fit : "impossible";
    forms.push(`pub card${id} : ${vars} → save ${call} ≡ (${abs}, ${bang})
card${id} ${args} = refl

fit${id} : ${vars} → Law ${call}
unfolding compute Rattle.eval.specs.Unheld.readHeads
${pats.map(p => `fit${id} ${p} ext = (${fit}, ${branch(abs)}, ${branch(bang)})`).join("\n")}

pub keep${id} : ${hypotheses} → (ed : Edit) → check (save ${call}) ed ≡ true → Reused ${call} ${obs} ed
keep${id} ${parameters} = reuse ${call} (fit${id} ${args}) (old.${id} ${parameters})
`);
  }
  if (names.size !== 117) throw Error(`Expected 117 signatures, got ${names.size}`);
  console.log("Predicted cards, subject to the AnTT check", Object.fromEntries(routes));
  for (const [edit, blocked] of [["wr_trial", []], ["abs", blockedAbs], ["!", blockedBang]] as const) {
    console.log(edit, names.size - blocked.length, "accepted. Excluded rows", blocked.join(" ") || "none");
  }
  const imports = rows.slice(0, rows.indexOf("\nsimplifyrow01 :"))
    .replace("mod Rows ", "mod Families ")
    .replace(/^use Rattle\.base\.specs\.Int\w+ as \w+\n/gm, "")
    .replace("from Rattle.Image use image\n", "")
    .replace("from Rattle.lower.specs.BaseSource use base_process\n", "")
    .replace("List, [],", "[],")
    .replace("observe, Observation, ", "").replace(", other_route", "")
    .replace("refl, ◌≡◌, ◌∙◌, ap", "refl, ◌≡◌")
    .replace("lift, rank", "rank");
  return imports + "use Rattle.Rows as old\nfrom Rattle.Guard use Edit, Law, save, check, Reused, reuse, impossible\n\n" + forms.join("\n");
}
