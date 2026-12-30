// Reuse the existing translation validator. Abstract just the bounded
// walks over the two parameters which change on installation.
import { readFileSync, writeFileSync, cpSync } from "node:fs";
import { resolve } from "node:path";
import { walk } from "./walk";
import { extension } from "./extend";
import { bundle, certificate } from "../verified/certificate";
import { folder } from "../verified/workspace";

const project = resolve(process.argv[2]);
const here = import.meta.dir;
const file = (dir:string, m:string) => resolve(dir, m+".antt");
const read = (dir:string, m:string) => readFileSync(file(dir,m),"utf8");
const indent = (s:string) => s.replace(/^(.+)/gm,"  $1");
const between = (s:string, a:string, b?:string) => {
  const i = s.indexOf(a), j = b ? s.indexOf(b,i+1) : s.length;
  if (i<0 || j<0) throw Error("missing marker "+a+" .. "+b);
  return s.slice(i,j);
};

function stage(dir:string, actual:boolean) {
  const local = actual ? "Rattle.certificate.crate.proofs." : "Rattle.";
  const source = (m:string) => read(here,m).replace(/Rattle\.([A-Z])/g,local+"$1")
    .replace("mod Ledger ",actual?"mod Ledger {𝓁} ":"mod Ledger ")
    .replace("from "+local+"Reuse use","from "+local+"Reuse "+(actual?"{𝓁} ":"")+"use")
    .replace(local+"Nested as",local+"Nested "+(actual?"{𝓁} ":"")+"as")
    .replace(local+"Ledger as",local+"Ledger "+(actual?"{𝓁} ":"")+"as");
  const modules = new Map<string,string>();
  modules.set("World",source("World"));
  modules.set("Foot",source("Foot"));
  modules.set("Ledger",source("Ledger"));
  modules.set("Examples",source("Examples"));
  const nest = source("Nested");
  modules.set("Nested",actual ? nest
    .replace("mod Nested ", "mod Nested {𝓁} ")
    .replace("abbrev w :", `from RattleDescriptions.Calls use ThisCall
use Rattle.reuse_nest.contracts {𝓁} as fast
use Rattle.eval.contracts {𝓁} as plain

abbrev w :`)
    .replace("nested : (n", "nested : (who : ThisCall) (n")
    .replace("nested n k", "nested who n k")
    .replace("continued : (n", "continued : (who : ThisCall) (n")
    .replace("continued n k", "continued who n k")
    .replace("later w previous (e.depth", "later w previous who (e.depth")
    .replace("innerP w entered (e.depth", "innerP w entered who (e.depth")
    + read(here,"NestPost") : nest);
  const loop = read(dir,"Loopgcd"), check = read(dir,"Checkgcd");
  const old = read(dir,"LoopgcdSource");
  const header = between(check,"from RattleGenerated","abbrev tag")
    .replace("mod Checkgcd","mod Reuse").replace(/^.*Loopgcd.*\n/gm,"")
    .replace(/^from .* use Process\n/gm,"")
    .replace(" as setup"," as boot").replace(" as entry"," as entering")
    .replace(" as ev"," as e")
    .replace("true, false","true, false, cond").replace("List, []","List, [], ◌∷◌")
    .replace("push, prefix,", "push, Context, Segment, clean, compose, prefix,");
  const extra = between(loop,"from native.List","from Rattle.LoopgcdSource".replace("Rattle.",local))
    .replace(/^.*Rule use.*\n/m,"");
  const setup = between(old,"abbrev pub fetched","abbrev pub address")
    .replace("(e.entry (call x) (st.with_bodies none installed))","(env.start proc world x)");
  const definitions = between(loop,"abbrev pub site","pub entry :")
    .replace("(e.entry (call n) (with_bodies none installed))","(env.start proc world n)")
    + between(loop,"abbrev branch","part0b0 :")
    + between(loop,"abbrev pub step","select :")
    + between(loop,"abbrev pub compiled","ready :");
  const sigs = ["entry"];
  const fields = sigs.map(m=> "pub "+between(loop,m+" :","unfolding compute").trim()).join("\n");
  const {defs,ticket,use} = walk(definitions,fields.slice(4));
  const proof = (between(loop,"path0 :","part1b0 :")+between(loop,"path1 :","out0b0end :")
      + between(loop,"out0b0 :","abbrev pub step")+between(loop,"select :","abbrev pub compiled")
      +between(loop,"pub laws :"))
      .replace(/\b(part\w+|out0b0end|ready)\b/g,"cert.$1");
  const wrap = between(check,"abbrev tag",actual?"-- The starting process":undefined)
    .replaceAll("setup.","boot.").replaceAll("entry.","entering.")
    .replaceAll("shape.entry","cert.entry").replaceAll("shape.","")
    .replaceAll("ev.","e.")
    .replace("(e.entry (call n) (with_bodies none installed))","(env.start proc world n)");
  const combined = header + extra + `
from Rattle.eval.specs.Process use Process
from Rattle.ir.specs use main, literal
from ${local}Call use fetch, apply
from ${local}LoopgcdProgram use name
from ${local}LoopgcdSource use call, body, installed
from ${local}Reduce use compute
from Rattle.eval.specs.Store use newest
from Rattle.facts.specs.Lemmas.State use done
use Rattle.eval.specs.Store as st
use Rattle.base.specs.Int64 as i
use ${local}World as env
use ${local}Rule as rule
use ${local}Foot as foot
from Rattle.eval.specs.Process use quiet_p
from Rattle.base.specs use nothing, ok
from Rattle.xir.specs use XStmt, julia
from Rattle.ir.specs use unreachable
from ${local}Engine use ended

${between(loop,"pub data Tag","abbrev pub site")}
mod _ (proc : Process) (world : ℕ) where
  abbrev bs : Option (List XCode)
  bs = st.bodies_of proc
  abbrev address : ℕ
  address = env.number-at proc world
${indent(setup+between(old,"abbrev pub first","abbrev pub value")+defs+ticket)}
  mod _ (cert : Ticket) where
${indent(indent(use(proof)+wrap))}
`;
  const cases: [string,string,string,string][] = [
    ["original","installed","installed","original"],
    ["added","env.extra","env.extra","plus"],
    ["prior","env.changed","installed","old"],
    ["renewed","env.restored","env.restored","again"],
    ["unrelated","env.shadow","env.shadow","unused"]
  ];
  function evidence([label,p,v,access]:string[]) {
    const args = p+" (newest "+v+")";
    const proofs = sigs.map(m => {
      const tail = between(loop,"unfolding compute\n"+m+" ", "\n\n").split("\n").slice(1).join("\n");
      const proof = tail.replace(m+" ","λ ").replace(" ="," .")
        .replace(/\b(site|head|caller|saved|initial|locals|test\w+|paint|next0|next1)\b/g,"$1 "+args)
        .replaceAll("checked ","rule.checked ");
      return "  "+m+" = "+proof;
    });
    return `pub ${label} : Ticket ${args}
unfolding compute
${label} = record { access = env.${access};
  present = refl; code = λ ci. refl; less = refl; minus = refl;
${proofs.join(";\n")} }
`;
  }
  modules.set("Reuse",combined+"\n"+cases.map(evidence).join("\n"));
  const imports = actual ? `from RattleDescriptions.Calls use ThisCall
use Rattle.invoke.contracts {𝓁} as fast
use Rattle.eval.contracts {𝓁} as ordinary
use Rattle.invoke.specs as plain
use Rattle.reuse_gate.contracts {𝓁} as gate` :
    "from Rattle.invoke.specs use ordinary, called\nfrom Rattle.entry.specs use gcd_entered";
  const fastPost = actual ? `fast.gcd_call-ensures-as-written tt who room record { now = call n }
      record { now = bodies_of p } record { old = initial; new = t } k b answer` :
    "called gcd_entered 4 room (call n) (bodies_of p) initial k b answer t";
  const slowPost = actual ? `ordinary.eval_ir-s_listen-ensures-as-written tt who b room record { now = call n }
      record { now = bodies_of p } record { old = initial; new = t } answer` :
    "ordinary room (call n) (bodies_of p) initial b answer t";
  const decision = source("Decision").replace("-- IMPORTS",imports)
    .replace("-- REGISTER",actual ? source("Register") : "")
    .replace("mod Decision ",actual?"mod Decision {𝓁} ":"mod Decision ")
    .replace("from "+local+"Reuse use","from "+local+"Reuse "+(actual?"{𝓁} ":"")+"use")
    .replace("  -- MAIN",`  pub dispatch : ${actual?"(who : ThisCall) ":""}(hit : Bool)
    (d n k f b : ℕ) (answer : Option Result) (t : State) →
    let room = suc (suc d) in
    let initial = start_at 1 f (start p w n) in
    ${actual?"gate.allows-ensures-as-written tt who s.live s.stamp w hit":"hit ≡ test (Ticket p) s w"} →
    cond hit (${fastPost}) (${slowPost}) →
    ${slowPost}
  dispatch ${actual?"who ":""}hit d n k f b answer t eq post =
    let room = suc (suc d) in
    let initial = start_at 1 f (start p w n) in
    choose hit (${fastPost}) (${slowPost})
      (λ h. invoke p w (sound (Ticket p) s w (sym eq ∙ h)) ${actual?"who ":""}d n k f b answer t) post`);
  modules.set("Decision",decision.replace("refl, sym, subst","refl, sym, subst, ◌∙◌"));
  const edits = ["f(x::Bool)=123\n","f(x::Int64)=87\n"].map(s => new TextEncoder().encode(s));
  modules.set("Extension", extension(edits,1,actual));
  const lib = read(dir,"Lib").replace(/^pub mod (World|Foot|Ledger|Nested|Extension|Reuse|Cases|Decision|Examples)\n/gm,"");
  if (!actual && !lib.includes("pub mod reuse_gate\n")) modules.set("reuse_gate","pub mod specs\n");
  for(const [name,body] of modules) writeFileSync(file(dir,name),body);
  writeFileSync(file(dir,"Lib"),lib+Array.from(modules.keys(),m=>"pub mod "+m+"\n").join(""));
}
stage(resolve(project,"src"),false);
cpSync(resolve(here,"gate/specs"),resolve(project,"src/reuse_gate/specs"),{recursive:true});
writeFileSync(resolve(project,"src/reuse_gate.antt"),"pub mod specs\n");
if (process.argv.includes("--contracts")) {
  bundle(project);
  const base = resolve(project,"packages",certificate);
  stage(resolve(base,"proofs"),true);
  const build = resolve(base,"BUILD.bazel");
  const deps = ["gate", "nest"].map(d => `        "//${folder}/reuse/${d}:reuse_${d}",\n`).join("");
  writeFileSync(build,readFileSync(build,"utf8").replace("    deps = [\n","    deps = [\n"+deps));
}
