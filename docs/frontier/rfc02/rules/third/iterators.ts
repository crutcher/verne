// Cross the zip and cycle rules. Keep the sources independent, so
// consuming one cannot change the other except through zip itself.
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { required, save } from "../common";

const start="s = Iterators.Stateful(1:3)\n";
const one="Iterators.Stateful(4:4)";
const cycle="Iterators.cycle("+one+")";
const pairs=(inputs:string)=>start+"for _ in zip("+inputs+"); end\nprintln(first(s))";
const programs:Record<string,string>={
  zip_empty:start+"iterate(zip(s, 1:0))\nprintln(first(s))",
  zip_enumerated:start+"iterate(zip(enumerate(s), 1:0))\nprintln(first(s))",
  zip_take:start+"iterate(zip(Iterators.take(s, 3), 1:0))\nprintln(first(s))",
  zip_single:pairs("s, "+one),
  zip_cycle:pairs("s, "+cycle),
  zip_reverse:pairs(cycle+", s"),
  zip_finite:pairs("s, Iterators.cycle("+one+", 2)"),
  cycle_done:"c = "+cycle+"\nst = iterate(c)[2]\nprintln((Base.isdone(c, st), iterate(c, st)))",
};

// A cycle can be empty even when its size trait says IsInfinite.
const sizes:Record<string,string>={
  size_empty:"z = zip((1,), Iterators.cycle(()))\nprintln((length(z), iterate(z)))",
  size_range:"z = zip(Iterators.cycle(1:0), 1:3)\nprintln((length(z), isempty(z)))",
  size_plain:"z = zip((1,), ())\nprintln((length(z), iterate(z)))",
  size_full:"z = zip(Iterators.cycle(1:1), 1:3)\nprintln((length(z), isempty(z)))",
  size_stateful:"z = zip(1:3, "+cycle+")\nprintln(length(z))\nfor x in z; println(x); end",
};
for (const [name,fixtures] of Object.entries({iterators:programs,sizes})){
  const dir=join(required("EVAL_WORK"),name);
  mkdirSync(dir,{recursive:true});
  save(join(dir,"files.json"),Object.entries(fixtures).map(([slug,body])=>{
    const file=join(dir,slug+".jl");
    writeFileSync(file,body+"\n");
    return {slug,file};
  }));
}
