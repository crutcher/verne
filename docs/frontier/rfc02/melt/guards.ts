// Extra tests drawn from the first lot. Exercise both answers to
// identity and check that entry rejects a conflicting maker range.
import { strict as assert } from "node:assert";
import { tickets } from "./screen";
import { selected } from "./trial";
import { sample, enter } from "./vectors";
import { input } from "./check";
import { loadCode, nil, num, one, zero, equal, pair, field } from "./values";
import { argumentsOf, value, items, list, instantiate } from "./entry";
import { run, stats } from "./counter";
import { term } from "./prepare";
import { start, execute } from "./specialise";
import { prefix } from "./prefix";
import { compile, inspect } from "./measure";
import { sink, restore } from "./sink";

const { root } = loadCode(term + "/step"), bank = new Map();
function graph(i: number) {
  const p = selected(tickets(import.meta.dir + "/first.jsonl")[i-1]);
  const m = enter(root,p,bank)!;
  const g = compile(root,m.state,m.ts,false,"repair",m.fixed);
  return { p, m, g };
}
if (process.argv[2] === "identity") {
  const { p, m, g } = graph(15);
  assert(g.kinds.identity && !inspect(g.p).first);
  const fast = sink(g.p);
  let checked = 0;
  for (const alias of [true,false]) {
    const { args, heap } = argumentsOf(p.boot,m.ts,[[1n],[2n]],alias);
    let s = instantiate(m.state,args,heap,nil,zero);
    const cursor = start(g.p,s), second = start(fast,s);
    let tests = 0;
    for (;;) {
      assert(++checked < 10000 && equal(restore(second).state,s));
      const next = run(root,input(s),undefined,undefined,bank)!;
      const v = execute(cursor,stats(),op => { if (op === "identity") tests++; });
      const u = execute(second,stats());
      if (!v) {
        assert(tests && !u && cursor.handoff === "return" && second.handoff === "return");
        assert(equal(field(next,9).b.b.a,value("Bool",alias ? one : zero)));
        break;
      }
      assert(u && equal(v,next));
      s = next;
    }
  }
  console.log(checked,"states matched for shared and distinct references");
} else {
  const { p, m, g } = graph(18);
  assert(g.p.checkFresh);
  const {args,heap} = sample(p,0);
  const old = items(heap);
  // Another object on the heap already has number three. Only a
  // counter strictly past it can certify the next and all later names.
  const extra = pair(pair(one,pair(nil,num(3))),old.at(-1)!.b);
  const rows = list([...old,extra]);
  for (const n of [0,3,4]) {
    const initial = instantiate(m.state,args,rows,nil,num(n));
    const out = prefix(g.p,initial,1);
    if (n <= 3) assert(out.moves === 0 && out.why === "decline" && out.state === initial);
    else assert(out.moves === 1 && equal(out.state,run(root,input(initial),undefined,undefined,bank)!));
  }
  console.log("Two unchanged declines and one accepted maker");
}
