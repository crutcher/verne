// Generate a separate crate per wire file so each method can be checked alone.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { strict as check } from "node:assert";
import { read, type Block } from "./wire";
import { graph, names, tuple } from "./graph";
import { select, branches, type Decision, type Jump } from "./select";
import { specs } from "./specs";

const indent = (s: string) => "    " + s.replaceAll("\n", "\n    ");
const args = (xs: string[]) => xs.map(x=>x+": u64").join(", ");
const result = (width:number) => tuple(Array(width+2).fill("u64"));

function kernel(name: string, bs: Block[], paths: (Decision | undefined)[]) {
  const width = Math.max(...bs.map(b=>b.width));
  const functions: string[] = [], proofs: string[] = [], inv: string[] = [];
  const given: string[] = [], needs: string[] = [];
  const reaches = (i:number, j:number) => branches(paths[i]).some(edge=>edge.to===j);
  // In a two-block cycle, inline one block at the end of its partner's
  // iteration. Keep both budget checks and both possible early stops.
  // Prefer a head which also jumps to itself.
  const via = (i:number, j:number) => i!==j && reaches(j,i) &&
    !reaches(j,j) && (reaches(i,i) || i>j);
  const helpers = new Set<number>();
  for (const [i,p] of paths.entries())
    for (const j of branches(p)) if (via(i,j.to)) helpers.add(j.to);
  bs.forEach((b,i) => {
    const p = paths[i], xs = names(b);
    const loop = branches(p).some(j=>j.to===i || via(i,j.to));
    const variables = ["n",...xs], all = ["total",...variables];
    const params = loop ? ["total",...variables.map(x=>"in_"+x)] : all;
    const assertion = `prove! { specs.Rule${i} ${all.join(" ")} };`;
    function stopped(k:number, prefix:string) {
      const result = ["total - "+prefix+"n", String(k), ...names(bs[k]).map(x=>prefix+x)];
      return `return ${tuple([...result,...Array(width-bs[k].width).fill("0")])};`;
    }
    function substitute(rt:string, prefix:string) {
      return rt.replace(/\bx\d+\b/g, x=>prefix+x);
    }
    function advance(j: Jump, k:number, prefix:string):string {
      const right = j.args.map(x=>substitute(x.rt,prefix));
      const n = prefix+"n";
      const test = `if ${n} < ${j.cost} {\n${indent(stopped(k,prefix))}\n}\n`;
      if (i===k && via(i,j.to)) {
        const ys = names(bs[j.to]).map(x=>"via_"+x);
        return test + [`let via_n = n - ${j.cost};`,...ys.map((y,m)=>`let ${y} = ${right[m]};`),
          `rule${j.to}(total, via_n, ${ys.join(", ")});`,run(paths[j.to],j.to,"via_")].join("\n");
      }
      if (j.to !== i) {
        return test + `return part${j.to}(total, ${n} - ${j.cost}, ${right.join(", ")});`;
      }
      return test + [...xs.map((x,k)=>`let next_${x} = ${right[k]};`),
        ...xs.map(x=>`${x} = next_${x};`),prefix ? `n = ${n} - ${j.cost};` : `n -= ${j.cost};`,"continue;"].join("\n");
    }
    function run(q?: Decision, k=i, prefix=""): string {
      if (!q) return stopped(k,prefix);
      if (!("test" in q)) return advance(q,k,prefix);
      const [yes,no] = "other" in q ? [q.equal,q.other] : [q.yes,q.no];
      return `if ${substitute(q.test.rt,prefix)} {\n${indent(run(yes,k,prefix))}\n} else {\n${indent(run(no,k,prefix))}\n}`;
    }
    // Share the exact same step proof at direct and inlined calls.
    if (helpers.has(i)) functions.push(`#[inline(always)]
fn rule${i}(${args(all)})
    requires { n ≤ total }
    ensures { specs.Rule${i} ${all.join(" ")} }
{
    ${assertion}
}`);
    const first = helpers.has(i) ? `rule${i}(${all.join(", ")});` : assertion;
    let body = first + "\n" + run(p);
    const at = (args: string[]) => `at${i} ${args.join(" ")}`;
    if (loop) {
      given.push(`part${i}-given`);
      inv.push(`abbrev pub part${i} {𝓁} : part${i}-given {𝓁, _}
part${i} = record {
  trip = λ t. (t.n ≤ t.args.total) ×
    (S.${at(params.map(x=>"t.args."+x))} ≡ S.${at(["t.args.total",...variables.map(x=>"t."+x)])});
  trip-measure = λ t. t.n;
}`);
      body = variables.map(x=>`let mut ${x} = in_${x};\n`).join("") + `'trip: loop {\n${indent(body)}\n}`;
    }
    const goal = `${helpers.has(i) ? "rule" : "part"}${i}-prove`;
    const known = loop ? ["t.args.total",...variables.map(x=>"t.trip."+x)] : params.map(x=>"t.args."+x);
    needs.push(goal+"-goal");
    proofs.push(`pub ${goal} {𝓁} : ${goal}-goal {𝓁}
${goal} t = S.step${i} ${known.join(" ")} ${loop ? "t.trip.invariant.0" : "t.requires"}`);
    functions.push(`#[inline(always)]
fn part${i}(${args(params)}) -> ${result(width)}
    requires { ${params[1]} ≤ total }
    ensures { specs.${at(params)} ≡ specs.rebuild result }
{
${indent(body)}
}`);
  });
  const xs = names(bs[0]);
  const code = `//! Generated from a graph. The result is moves, block, then words.
#![targets("x86_64-linux")]
#![total]
#![never_panics]

pub fn ${name}(${args(["left",...xs])}) -> ${result(width)}
    ensures { specs.Agrees left ${xs.join(" ")} result }
{
    part0(left, left, ${xs.join(", ")})
}

${functions.join("\n\n")}
`;
  const header = (k:string) => `-- Generated with the function and its graph.
from RattleGenerated.Prelude use ThisTarget
mod ${k} ⦃this_target : ThisTarget⦄ where

use Rattle.${name}.specs as S`;
  return { code, proofs:`${header("proofs")}
from Rattle.${name}.crate.needs use ${needs.join(", ")}
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic

${proofs.join("\n\n")}
`, invariants: inv.length ? `${header("invariants")}
from Prim.Native.Nat use ◌≤◌
from std.Path use ◌≡◌
from Rattle.${name}.crate.given use ${given.join(", ")}

${inv.join("\n\n")}
` : undefined };
}

export function generate(name: string, wire: string, out = import.meta.dir) {
  check(/^[a-z][a-z_0-9]*$/.test(name));
  const bs = read(wire), paths = bs.map(select);
  const {code,proofs,invariants} = kernel(name, bs, paths);
  for (const dir of ["src","specs","proofs"]) mkdirSync(`${out}/${name}/${dir}`,{recursive:true});
  const put = (path:string, data:string) => writeFileSync(`${out}/${name}/${path}`,data);
  put("specs/Graph.antt",graph(bs));
  const split = bs.some(b=>b.body.tag === "equal");
  if (split) copyFileSync(import.meta.dir+"/Compare.antt",`${out}/${name}/specs/Compare.antt`);
  put("specs/Lib.antt", "pub mod Graph\n" + (split?"pub mod Compare\n":"") + specs(bs,paths,`Rattle.${name}.specs.Graph`));
  put("src/lib.rt",code);
  put("proofs/Lib.antt",proofs);
  if (invariants) put("proofs/Invariants.antt",invariants);
  put("BUILD.bazel", `load("@rattle//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "${name}",
    logic = "//docs/frontier/rfc02/melt-rattle:logic",
    visibility = ["//docs/frontier/rfc02/melt-rattle:__subpackages__"],
    deps = ["@rattle//library/std"],
)
`);
}
if (import.meta.main) generate(process.argv[2],process.argv[3]);
