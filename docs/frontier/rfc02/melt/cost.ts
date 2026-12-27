// Compare both implementations against Core. The counter is active
// only between entry to the selected loop head and its own back edge.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { type Code, loadCode, loadData, pair, nil, zero, field, equal } from "./values";
import { type Bank, stats, run } from "./counter";
import { stack, input } from "./check";
import { argumentsOf, instantiate, text, methodId } from "./entry";
import { example, examples } from "./inputs";
import { lot } from "./draw";
import { dispatch, exported } from "./pool";
import { term } from "./prepare";
import { sink, fuse, restore } from "./sink";
import { follow } from "./trips";
import { selected } from "./trial";
import { enter, sample } from "./vectors";
import { tickets, type Witness } from "./screen";
import { compile, inspect, caught } from "./measure";
import { audit, unexpected } from "./audit";
import { execute, start } from "./specialise";

function earlier(root: Code, bank: Bank, index: number, i: number) {
  const pick = [...lot(),...lot(true)][index-10];
  const boot = loadData(process.env.IMAGES + "/" + pick.suite);
  const fn = exported(pick.suite,boot).entries.get(pick.object)!.f!;
  const ts = pick.ts;
  const {state} = dispatch(root,boot,fn,ts,bank);
  assert.equal(methodId(state),pick.object);
  const m = {fn,ts,state:pair(boot.a,state.b),fixed:undefined};
  return {m, ...argumentsOf(m.state,ts,(index >= 40 ? examples : example)(ts,i),i%3 === 0,100000+100*i)};
}

function measure(w: Pick<Witness,"from" | "to" | "trips" | "trial" | "header">, phase: string,
  limit = 2000, old?: number) {
  const { root } = loadCode(term + "/step");
  const bank: Bank = new Map();
  function current() {
    const p = selected(w as Witness);
    return {m:enter(root,p,bank)!, ...sample(p,w.trial)};
  }
  const {m,args,heap} = old === undefined ? current() : earlier(root,bank,old,w.trial);
  const { p: graph, kinds } = compile(root,m.state,m.ts,false,phase,m.fixed);
  assert(!inspect(graph).first && kinds.handoff && !unexpected(kinds));
  const single = sink(graph), fast = fuse(single);
  assert(!unexpected(audit(fast)));
  const initial = instantiate(m.state,args,heap,nil,zero);
  const r = follow(root, initial, bank, limit);
  const loop = r.loops.find(l => l.depth === 1 && l.from === w.from && l.to === w.to)!;
  // Screening can stop early. Count all completed trips here.
  assert(loop.trips.length >= w.trips && r.end >= 0);
  const active = new Set<number>();
  for (const trip of loop.trips) {
    for (let i = trip.start; i < trip.end; i++) {
      assert(!active.has(i));
      active.add(i);
    }
  }
  const before = stats(), mid = stats(), after = stats(), outside = stats();
  const work: Record<string,number> = {}, sites: Record<string,number> = {};
  let checked = 0, rebuild = 0, outsideIdentity = 0;
  for (const nested of [false,true]) {
    let s = nested ? caught(root,initial,m.fn,args,bank) : initial;
    const a = start(graph,s), b = start(single,s), c = start(fast,s);
    assert(!a.declined && !b.declined && !c.declined);
    let cut = 0;
    for (let i=0; ; i++) {
      assert(i < limit && equal(s,restore(b).state));
      checked++;
      const count = !nested && active.has(i);
      const f = stack(s).b.a;
      const where = () => text(f.a.a) + "@" + field(f,1).n;
      const v = execute(a,count ? before : outside);
      const u = execute(b,count ? mid : outside, count ? op => {
        if (["case","reload","identity"].includes(op)) {
          const key = where() + " " + op;
          sites[key] = 1 + (sites[key] ?? 0);
        }
      } : undefined);
      if (i === cut) {
        assert(equal(s,restore(c).state));
        const step = execute(c,count ? after : outside, op => {
          if (count) work[op] = 1 + (work[op] ?? 0);
          else if (!nested && op === "identity") outsideIdentity++;
        });
        if (step) {
          cut += Number(step.n);
          assert(v && cut > i && cut < limit);
          if (!nested) for (let j=i; j<cut; j++) assert.equal(active.has(j),count);
        } else assert(!v && c.handoff === a.handoff);
      }
      if (!v) {
        assert(!u && a.handoff && b.handoff === a.handoff && i === cut && i >= loop.trips.at(-1)!.end);
        if (!nested) rebuild = restore(c).pairs;
        break;
      }
      assert(u);
      s = run(root,input(s),undefined,undefined,bank)!;
      assert(equal(v,s));
    }
  }
  assert.equal(Object.values(work).reduce((x,y) => x+y,0),after.ops);
  for (const op of ["case","identity","reload"]) assert.equal(work[op] ?? 0,
    Object.entries(sites).reduce((n,[s,k]) => n + (s.endsWith(" "+op) ? k : 0),0));
  assert.equal(before.defs+before.code+after.defs+after.code,0);
  return {header:w.header,phase,checked,rebuild,moves:active.size,trips:loop.trips.length,
    reads:loop.trips.reduce((n,t) => n+t.reads,0), writes:loop.trips.reduce((n,t) => n+t.writes,0),
    before:before.ops, single:mid.ops, after:after.ops,work,sites,outsideIdentity};
}

if (import.meta.main) {
  const [file,rows,worker] = process.argv.slice(2);
  const old = file === "census";
  const picked = old ? [...lot(),...lot(true)] : tickets(file);
  const results = readFileSync(rows,"utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
  for (const r of results) {
    const loop = old && r.loops.find(l => l.depth === 1 && l.vector);
    if (old ? !r.melt || !loop : r.first) continue;
    const i = r.index;
    const header = picked[old ? i-10 : i].header;
    if (!old) assert.equal(r.header,header);
    if (worker === undefined) {
      const p = Bun.spawnSync(["timeout","-k","2s","598s","bun",import.meta.path,file,rows,String(i)],
        {stderr:"inherit"});
      assert(p.success,header);
      console.log(p.stdout.toString().trim());
    } else if (i === Number(worker)) {
      const cost = old ? measure({...loop,header,trial:loop.trial-1,trips:loop.n},"numeric",2000,i)
        : measure(picked[i],r.phase,r.limit);
      console.log(JSON.stringify(cost));
    }
  }
}
