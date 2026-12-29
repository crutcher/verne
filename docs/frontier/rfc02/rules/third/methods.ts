// Separate method installation from the possibly expensive display
// of the returned value. Vary the slot type, result and scope.
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { required, save } from "../common";

const dir=join(required("EVAL_WORK"),"methods");
mkdirSync(dir,{recursive:true});
const power="struct P end\nBase.:^(::P,n::Int) = \"ordinary\"\n"+
  "Base.literal_pow(::typeof(^),::P,::Val{n}) where {n} = \"literal\"\n";
const structure="struct D end\n";
const guard=structure+"Base.convert(::Type{D}, d::D) = error(\"never called\")\n";
const programs:Record<string,string>={
  typed_guard:guard+"f(v) = (x::D = v; x)\nprintln(f(D()) isa D)",
  typed_default:structure+"f(v) = (x::D = v; x)\nprintln(f(D()) isa D)",
  typed_display:structure+"println(D())",
  typed_result:"f(v) = (x::Int = v)\nprintln(f(true))",
  typed_slot:"f(v) = (x::Int = v; x)\nprintln(f(true))",
  typed_store:"f(v) = (x::Int = v; x = false; x)\nprintln(f(true))",
  typed_changed:"f(T) = (x::T = 1; T = Bool; x = 0; x)\nprintln(f(Int))",
  qualified_bound:structure+"convert=5\nBase.convert(::Type{D},x::Int)=x+3\nprintln(convert)",
  qualified_called:structure+"Base.convert(::Type{D},x::Int)=x+3\nprintln(Base.convert(D,4))",
  qualified_power:power+"n=2\nprintln(P()^n)",
  qualified_literal:power+"println(P()^2)",
};
save(join(dir,"files.json"),Object.entries(programs).map(([slug,body])=>{
  const file=join(dir,slug+".jl");
  writeFileSync(file,body+"\n");
  return {slug,file};
}));
