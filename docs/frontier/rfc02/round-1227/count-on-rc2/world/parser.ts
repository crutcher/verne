// Compare the parser editions without changing any exporter code.
import { mkdirSync,writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const work = process.env.EVAL_WORK+"/world";
const julia = process.env.RC2 ?? process.env.HOME+"/.local/opt/julia-1.14.0-rc2/bin/julia";
mkdirSync(work+"/depot",{recursive:true});
const text = [
  "typegroup\nend",
  "typegroup\n struct A\n  bs::Vector{B}\n end\n struct B\n  a::A\n end\nend\nfieldtype(A,:bs)",
];
const probe = `
s = read(ARGS[1],String)
m = ARGS[2]=="Main" ? Main : nothing
xs = Meta.parseall(s;filename="REPL",mod=m).args
x = first(x for x in xs if !(x isa LineNumberNode))
println("edition ",isnothing(m) ? Base.OLDEST_EDITION : Core.get_edition(m), " first ", typeof(x)," ",x isa Expr ? x.head : x)
let v=nothing
    try
        for x in xs
            x isa LineNumberNode && continue
            Meta.lower(Main,x)
            v = Core.eval(Main,x)
        end
        println(v)
    catch err
        println(typeof(err))
    end
end`;
for (const s of text) {
  writeFileSync(work+"/test.in",s);
  for (const mod of ["default","Main"]) {
    const p = Bun.spawnSync([julia,"-O1","--startup-file=no","--threads=1","-C","x86-64","-e",probe,"test.in",mod],{
      env:{...process.env,JULIA_DEPOT_PATH:work+"/depot:",TMPDIR:work,OPENBLAS_NUM_THREADS:"1"},
      timeout:20000,cwd:work,stdout:"inherit",stderr:"inherit"});
    assert(p.success);
  }
}
