// A separate measuring instrument, compiled only in scratch space. It
// copies the machine, associates an owner with each instruction and emits
// counters on stderr. Never use this executable to time or certify a run.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs"
import {timed} from "./meter"
const clock=process.argv.includes("--clock")
const dir = process.env.EVAL_WORK!+(clock?"/meter":"/counter")
const root = "docs/frontier/rfc02/one-evaluator/"
mkdirSync(dir,{recursive:true})
function source(f:string) {
  return readFileSync(root+f,"utf8")
    .replace(/^#!\[.*\]\n|^ghost \{.*\n|^use core::marker::Model;\n/gm,"")
    .replace(/^impl Model for [^]*?^\}\n/gm,"")
    .replace(/^ +(requires|ensures) [^{}]*\{[^{}]*\}\n/gm,"")
    .replace(/\b(one|arithmetic|prefix|wire)::/g,"crate::$1::")
    .replace(/#\[cfg\(test\)\][^]*/,"")
}
const one=clock?timed(source("src/lib.rt")):source("src/lib.rt")
  .replace("pub enum Code {","pub enum Code {\n    Owner(usize, Rc<Code>),")
  .replace("Some(Code::Lam(body))", "Some(Code::Owner(_, body)) | Some(Code::Lam(body))")
  .replace("match c {\n        Code::Lit(n) => Some","let c = match c { Code::Owner(_, body) => body.as_ref(), _ => c };\n    match c {\n        Code::Lit(n) => Some")
  .replace("Code::Closed(body) => match body.as_ref() {","Code::Closed(body) => match (match body.as_ref() { Code::Owner(_, x) => x.as_ref(), x => x }) {")
  .replace("match c {\n        Code::Lit(n) => {","match c {\n        Code::Owner(_, _) => Control::Bad,\n        Code::Lit(n) => {")
  .replace("let Code::Split(c, d) = x.as_ref() else {", "let arm = match x.as_ref() { Code::Owner(_, body) => body.as_ref(), other => other };\n        let Code::Split(c, d) = arm else {")
  .replaceAll("let mut n = fuel;",`let mut n = fuel;
    let mut owner = 0usize;
    let mut counts: Vec<u64> = Vec::new();
    for _i in 0..4096 { counts.push(0); }`)
  .replaceAll("m = match m {",`if let Control::Go(c, _) = &m {
            if let Code::Owner(i, _) = c.as_ref() { owner = *i; }
        }
        counts[owner] += 1;
        m = match m {`)
  .replaceAll("Control::Go(c, e) => {\n                ",`Control::Go(c, e) => {
                let instruction = match c.as_ref() {
                    Code::Owner(_, a) => a.as_ref(),
                    a => a,
                };
                `)
  .replaceAll("let next = enter(c.as_ref(),","let next = enter(instruction,")
  .replaceAll("Code::Memo(body) = c.as_ref()","Code::Memo(body) = instruction")
  .replace("return Some(hit);",`let mut line = Vec::new();
        line.extend_from_bytes(b"hit ");
        line.extend_from_bytes(&Nat::from_u64(hit.0).to_text(10));
        line.push(10);
        std::io::write_all(2, &line);
        return Some(hit);`)
  .replace(/return Some\((value|\(n, v\))\);/g, (statement:string, v:string)=>
    (v=="value"?"":"counts[owner] -= 1;\n                ")+`let mut out = Vec::new();
                for i in 0..counts.len() {
                    if counts[i] != 0 {
                        out.extend_from_bytes(&Nat::from_u64(i as u64).to_text(10));
                        out.push(32);
                        out.extend_from_bytes(&Nat::from_u64(counts[i]).to_text(10));
                        out.push(10);
                    }
                }
                std::io::write_all(2, &out);
                `+statement)
const raw = source("prefix/wire/src/lib.rt")
const wire = clock?raw:raw
  .replace("0 => Some(Code::Lit", "99 => Some(Code::Owner(self.number()? as usize, self.reference(cs)?)),\n            0 => Some(Code::Lit")
for(const [f,text] of Object.entries({one,wire,arithmetic:source("arithmetic/src/lib.rt"),prefix:source("prefix/src/lib.rt"),
   main:`#![targets("x86_64-linux")]
mod arithmetic;
mod one;
mod wire;
mod prefix;
`+source("observe/src/main.rt").replace(/^\/\/!.*\n/,"")}))writeFileSync(dir+"/"+f+".rt",text)
const result=Bun.spawnSync(["/var/tmp/dev-claude/desk/rattle-kit/build.sh",dir,dir+"/run","-O3"],
  {env:{...process.env,RATTLE:process.env.RATTLE!+"/rattle"},stderr:"inherit",stdout:"inherit"})
process.exit(result.exitCode??1)
