// Link the functions to the checker's actual reader. The trial data start
// after the proof plans. No block, state tree or certificate is read twice.
import { strict as check } from "node:assert";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { collect } from "./paths";

const here = import.meta.dir;
const source = readFileSync(here+"/../melt-proof/checker/bench/src/main.rt","utf8");
const head = source.indexOf("    let ok = verdict(");
const tail = source.indexOf("    let mut out = Vec::new();",head);
check(head>0 && tail>head);
const ms = collect();
const functions = ms.map(({key}) => `
fn test_${key}(c: &Rc<Code>, q: &Rc<V>, p: &[Block], bank: &[Ticket], ws: &[Plan],
               input: &mut Input, values: &[Rc<V>]) -> Option<bool> {
    let Some(m) = ${key}::link(c, q, p, bank, ws) else { return Some(false); };
    let count = input.number()?;
    if count == 0 { return Some(false); }
    for _i in 0..count {
        let args = registers(input, values)?;
        let budget = input.number()?;
        let moves = input.number()?;
        let expected = input.reference(values)?;
        let got = ${key}::${key}(&m, budget, args);
        if got.moves != moves || !checker::same_value(&got.state, &expected) { return Some(false); }
    }
    Some(true)
}
`);
const cases = ms.map(({key},i) =>
  `        ${i} => test_${key}(&c, &q, &p, &bank, &ws, input, &values)?,`);
const main = source.slice(0,head).replace(", verdict};","};") + `    let method = input.number()?;
    let mut values = Vec::new();
    for v in vs { values.push(v.clone()); }
    for _i in 0..input.number()? {
        let x = match input.number()? {
            0 => V::Num(Nat::from_u128(((input.number()? as u128) << 64) | input.number()? as u128)),
            1 => V::Pair(input.reference(&values)?, input.reference(&values)?),
            _ => return None,
        };
        values.push(Rc::new(x));
    }
    let ok = match method {
${cases.join("\n")}
        _ => return None,
    };
    while let Some(_) = values.pop() {}
` + source.slice(tail) + `
use nat::Nat;

fn registers(input: &mut Input, values: &[Rc<V>]) -> Option<frames::Frame> {
    let mut ns = Vec::new();
    let mut vs = Vec::new();
    for _i in 0..input.number()? {
        let v = input.reference(values)?;
        let V::Num(x) = v.as_ref() else { return None; };
        ns.push(x.clone());
    }
    for _i in 0..input.number()? {
        vs.push(input.reference(values)?);
    }
    Some(frames::load(ns, vs))
}
` + functions.join("");
const dir = here+"/exercise";
mkdirSync(dir+"/src",{recursive:true});
writeFileSync(dir+"/src/main.rt",main);
const deps = ["frames",...ms.map(m=>m.key)].map(key => `        "//docs/frontier/rfc02/melt-rattle/${key}",`);
const build = readFileSync(here+"/../melt-proof/checker/bench/BUILD.bazel","utf8")
  .replace('name = "bench"', 'name = "exercise"').replace("    deps = [","    deps = [\n"+deps.join("\n"));
writeFileSync(dir+"/BUILD.bazel",build);
mkdirSync(dir+"/proofs",{recursive:true});
copyFileSync(here+"/../melt-proof/checker/bench/proofs/Lib.antt",dir+"/proofs/Lib.antt");
