// Validate the ledger before displaying a score. Headers are unique
// across the two lots. The two runs of the first lot must match by
// rank and input, even if one failed to build a graph.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { tickets } from "./screen";
import { lot } from "./draw";
import { unexpected } from "./audit";

function rows(path: string) {
  return readFileSync(path+".jsonl","utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
}
const ledger = (file: string) => rows(process.argv[2]+"/"+file);
const first = tickets("first.jsonl"), second = tickets("second.jsonl"), pool = tickets("vector-pool.jsonl");
assert(first.length === 20 && second.length === 20);
assert.equal(new Set([...first,...second].map(w => w.header)).size,40);
const pretty = (x: string) => "`"+x+"`";
const say = console.log;
function table(head: string, lines: string[][]) {
  say("\n| "+head+" |");
  say("|"+"---|".repeat(head.split("|").length));
  for (const line of lines) {
    assert.equal(line.length,head.split("|").length);
    say("| "+line.join(" | ")+" |");
  }
  say("");
}
function check(r: any) {
  if (r.first) return;
  assert.equal(r.first,"");
  assert.equal(r.count,8);
  assert.equal(Object.values<number>(r.ending).reduce((a,b)=>a+b,0),8);
  assert.equal(r.reasons.length,0);
  assert(!unexpected(r.kinds) && !r.kinds.resume && r.kinds.handoff);
  for (const t of [r.empty,r.suspended]) {
    assert(t.handoffs === 8 && t.fallback === 0 && t.moves === r.empty.moves);
    assert.equal(t.prefix.defs+t.prefix.code+t.guard.defs+t.guard.code,0);
  }
}
function trial(file: string, which: typeof first, phase: string) {
  const main = ledger(file), more = ledger(file+"-long");
  assert.equal(main.length,20);
  for (const [i,r] of main.entries()) {
    assert(i === r.index && which[i].header === r.header && r.phase === phase && !r.limit);
    check(r);
  }
  assert.deepEqual(more.map(r => r.index),main.filter(r => r.first === "sample move limit").map(r => r.index));
  for (const r of more) {
    assert(r.header === main[r.index].header && r.phase === phase && r.limit === 12000);
    check(r);
  }
  const pass = main.filter(r => !r.first).length;
  const extra = more.filter(r => !r.first).length;
  return {file,main,more,pass,extra};
}
const blind = trial("blind",first,"numeric"), fit = trial("fit",first,"repair"), test = trial("test",second,"repair");
const census = ledger("census").sort((a,b) => a.index-b.index);
assert.equal(census.length,70);
for (const [i,r] of census.entries()) assert.equal(r.index,i);
const own = census.filter(r => r.loops.some(l => l.depth === 1));
const vector = own.filter(r => r.loops.some(l => l.depth === 1 && l.vector));
const tally = (xs: any[]) => xs.filter(r => r.melt).length + "/" + xs.length;
say("# Loops over vectors\n");
say("The two blind scores were **"+blind.pass+"/20** and **"+test.pass+"/20**. The pool held "+pool.length+
  " distinct headers. Each draw used a different seed. See the [protocol](README.md#drawing-methods-that-loop-over-a-vector).\n");
say("## Earlier seventy\n");
say("Melted among methods with their own loop, **"+tally(own)+"**. Among those touching elements, **"+tally(vector)+
  "**. P numbers are zero-based indices. Only entries with a qualifying edge are shown. Sample numbers start at one.");
table("ID | Method | Owner (depth) | Edge | Sample | Trips | Reads / writes | Melt",census.flatMap(r =>
  r.loops.map(l => ["P"+r.index,pretty(r.name),pretty(l.name)+" ("+l.depth+")",l.from+" → "+l.to,
    l.trial,l.n,l.r+" / "+l.w,r.melt ? "yes" : "no"])));
say("## Draws\n");
say("Only the first and third rows are blind. The last column adds follow-ups for the move limit alone.");
table("Lot | Compiler | Melted | Move limit only | With 12,000 moves", [blind,fit,test].map(x =>
  [x === test ? "Second" : "First",x === blind ? "Prior" : "Repaired",x.pass+"/20",String(x.more.length),(x.pass+x.extra)+"/20"]));
function stop(r: any) {
  if (!r.first) return "**melt**";
  return r.first.split(" at ")[0].replace("definition stop ","").replace("a method whose code this image doesn't have: ","missing ")
    .replace("a name that this image doesn't have: ","missing ").replace("a read past the end of a layout record","layout read")
    .replace("a write past the end of an object","object write");
}
function outcome(r: any) {
  return stop(r) + (r.ending ? " ("+(r.ending.return ?? 0)+"/"+(r.ending.throw ?? 0)+")" : "");
}
say("The numbers after each result are returns / throws before the scoring limit. Failures keep their place. "+
  "Witnesses give trips and reads / writes up to the screening cutoff. F and S numbers are draw ranks.");
for (const [tag,draw,results] of [["F",first,blind],["S",second,test]] as const) {
  table("Rank | Method | Source | Trips | R / W"+(tag === "F" ? " | Prior" : "")+" | Repaired",draw.map((w,i) => {
    const r = results.main[i];
    return [tag+(i+1),pretty(r.name ?? w.header.split("(")[0]),w.header.split(" ").at(-1)!,String(w.trips),
      w.reads+" / "+w.writes,...(tag === "F" ? [outcome(r),outcome(fit.main[i])] : [outcome(r)])];
  }));
}
say("### Earlier repair cases");
const previous = [...rows("../../../../desk/own/wider/numeric-all"),...rows("../../../../desk/own/wider/numeric-fresh")];
const earlier = ledger("earlier");
assert.deepEqual(earlier.map(r => r.index),[17,40,42,59,69]);
table("Index | Method | Prior | Repaired | Repaired blocks",earlier.map(r => {
  check(r);
  const old = previous.find(x => x.index === r.index);
  assert.equal(old.name,r.name);
  return ["P"+r.index,pretty(r.name),stop(old),stop(r),String(r.blocks)];
}));

say("## Completed trips");
say("One call per success, using the screen input or earlier census sample. R / W counts elements over all completed trips. "+
  "The next four columns are means per trip. Single defers state construction. After also joins moves between stops. "+
  "Checks count outer access bounds branches, reference construction and access branches over all trips. "+
  "Reloads are totals inside the trips. Identity gives tests inside / outside them. Last is the number of pairs to rebuild once at the handoff.");
const oldPicks = [...lot(),...lot(true)];
function costs(key: string, selected: any[], tag: string) {
  const rows = ledger(key+"-cost");
  assert.deepEqual(rows.map(r => r.header),selected.map(r => r.header));
  return rows.map((r,i) => {
    const n = r.trips;
    assert(n >= 3 && r.reads+r.writes > 0 && r.moves >= n && r.checked > 2*r.moves);
    assert.equal(Object.values<number>(r.work).reduce((a,b)=>a+b,0),r.after);
    const a = selected[i];
    const prior = tag === "P";
    assert.equal(r.phase,prior ? "numeric" : a.phase);
    const id = tag+(prior ? a.index : a.index+1);
    const mean = (x: number) => (x/n).toFixed(1);
    const at = (site: string) => r.sites[site+" case"] ?? 0;
    const checks = [at("checkbounds@6"),at("getindex@10")+at("_setindex!@9"),at("getindex@11")+at("_setindex!@10")];
    return [id,pretty(a.name),String(n),r.reads+" / "+r.writes,mean(r.moves),mean(r.before),mean(r.single),mean(r.after),
      checks.join(" / "),String(r.work.reload ?? 0),(r.work.identity ?? 0)+" / "+r.outsideIdentity,String(r.rebuild)];
  });
}
const columns = "ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild";
say("\n### Earlier vector loops");
table(columns,costs("census",vector.filter(r => r.melt).map(r => ({...r,header:oldPicks[r.index-10].header})),"P"));
for (const x of [blind,fit,test]) {
  say("### "+(x === test ? "Second" : "First")+" lot, "+(x === blind ? "prior" : "repaired")+" compiler");
  const tag = x === test ? "S" : "F";
  table(columns,costs(x.file,x.main.filter(r => !r.first),tag));
  if (x.more.length) {
    say("Follow-up only, with 12,000 moves. "+x.more.map(r => tag+(r.index+1)+" "+outcome(r)).join(", ")+".");
    table(columns,costs(x.file+"-long",x.more.filter(r => !r.first),tag));
  }
}
say("See [checks inside the loop](README.md#checks-inside-the-loop) for the comparison with Julia.");
