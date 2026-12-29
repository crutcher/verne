// Small ordinary scripts for the command line, both engines and replay.
// Each control changes only how the relevant operand is supplied.
import {join} from "node:path";
import {mkdirSync, writeFileSync} from "node:fs";
import {required,save} from "../common";

function chain(middle:string){
  return `let x=3
    (<) = (a,b) -> (x=0; isless(a,b))
    println(2 < ${middle} < 1)
end`;
}
const names=(use:boolean)=>`valid(p) = try
    ${use?"fieldcount(":""}NamedTuple{p,Tuple{Int,Int}}${use?")":""}
    true
catch
    false
end
println(valid((:a,:a)))`;
const store=(index:string)=>`f(i, x) = (print(i); x)
f(2, [0])[${index}] = f(1, 7)
println()`;
const row="s = Iterators.Stateful(1:4)\n";
const witnesses={
  chain:chain("x"),
  fixed_chain:chain("identity(x)"),
  tail_store:store("end"),
  splat_store:store("f(3, (1,))..."),
  fixed_store:store("f(3, 1)"),
  splat_read:`s = Iterators.Stateful(2:2)
v = [10,20]
v[identity(s)...,1] += 1
println(v)`,
  fixed_read:`s = Iterators.Stateful(2:2)
v = [10,20]
v[Tuple(s)...,1] += 1
println(v)`,
  selected:row+"println([x for (x,y) in (s,) if x==1])",
  selected_loop:row+`v = Int[]
for (x,y) in (s,)
    x==1 && push!(v,x)
end
println(v)`,
  invalid_names:names(false),
  used_names:names(true),
  empty_zip:"println(length(zip(0:typemax(Int), 1:0)))",
  short_zip:"println(length(zip(typemin(Int):typemax(Int), 1:2)))",
  empty_take:"println(length(Iterators.take(0:typemax(Int), 0)))",
  skip_zip:`s = Iterators.Stateful(1:3)
iterate(zip(skipmissing(s), 1:0))
println(first(s))`,
  // Observe the binding too. An engine can return false just by
  // calling the wrong comparison.
  global_chain:`x = 3
(<)(a,b) = (global x=0; isless(a,b))
println(2 < x < 1)
println(x)`,
  global_saved:`x = 3
(<)(a,b) = (global x=0; isless(a,b))
println(2 < x+0 < 1)
println(x)`,
  // Use the primitive write as well so the source route can finish.
  core_chain:`x = 3
(<)(a,b) = (Core.setglobal!(Main,:x,0); isless(a,b))
println(2 < x < 1)
println(x)`,
  core_saved:`x = 3
(<)(a,b) = (Core.setglobal!(Main,:x,0); isless(a,b))
println(2 < x+0 < 1)
println(x)`,
  count_zip:`function steps(z)
    n = 0
    for p in z; n = n + 1; end
    n
end
z = zip(typemin(Int):typemax(Int), 1:2)
println(length(z))
println(steps(z))`,
};
const dir=join(required("EVAL_WORK"),"witness");
mkdirSync(dir,{recursive:true});
const select=new Set(process.argv.slice(2));
const entries=Object.entries(witnesses).filter(([slug])=>!select.size || select.has(slug));
if(select.size && select.size!==entries.length)throw Error("Unknown witness");
save(join(dir,"files.json"),entries.map(([slug,source])=>{
  const file=join(dir,slug+".jl");
  mkdirSync(join(dir,slug),{recursive:true});
  writeFileSync(file,source+"\n");
  return {slug,file};
}));
