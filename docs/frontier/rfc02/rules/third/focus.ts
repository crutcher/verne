// Controls for keyword evaluation order. Compare the positional value
// with an explicit saved copy, a function call, and a mutable callee.
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { required, save } from "../common";
const dir=join(required("EVAL_WORK"),"focus");
mkdirSync(dir,{recursive:true});
const programs:Record<string,string>={
  local_arg: "f(x) = string(x; base=(x=2))\nprintln(f(5))",
  stored_arg: "f(x) = (y=x; string(y; base=(x=2)))\nprintln(f(5))",
  called_arg: "f(x) = string(identity(x); base=(x=2))\nprintln(f(5))",
  global_arg: "x=5\nprintln(string(x; base=(x=2)))",
  local_callee: "f(g) = g(5; base=(g=repr; 2))\nprintln(f(string))",
  direct_kw: "f(a; k)=a\ng(x)=f(x; k=(x=2))\nprintln(g(1))",
  reference: "f(x) = string(x[1]; base=(x[1]=2))\nprintln(f([5]))",
  missing_arg: "f() = string(x; base=(x=2))\nprintln(f())",
  keyword_reads: "f(x) = string(5; base=x, pad=(x=2))\nprintln(f(10))",
  plain_call: "f(x) = tuple(x, (x=2; x))\nprintln(f(1))",
};
save(join(dir,"files.json"),Object.entries(programs).map(([slug,body])=>{
  const file=join(dir,slug+".jl");
  writeFileSync(file,body+"\n");
  return {slug,file};
}));
