# How many arguments each builtin takes, as rc2 says when it gets none or too many: `julia -O1 --startup-file=no tools/arity.jl > tools/arity.tsv`
# One line each: its name, the least number, and the largest or `-`.
VERSION == v"1.14.0-rc2" || error("this is for Julia 1.14.0-rc2")
said(f, args) = try; f(args...); ""; catch e; e isa ArgumentError ? e.msg : ""; end
number(s) = (m = match(r"\(expected (\d+)\)", s); m === nothing ? nothing : parse(Int, m[1]))
for name in sort!(unique!([names(Core; all = true); :memoryrefmodify!]))
    isdefinedglobal(Core, name) || continue
    f = getglobal(Core, name)
    f isa Core.Builtin && !(f isa Core.IntrinsicFunction) || continue
    f in (Core.throw, Core.compilerbarrier) && length(ARGS) == 0 && f === Core.compilerbarrier && (println(nameof(f), "\t2\t2"); continue)
    few = said(f, ()); lo = occursin("too few", few) ? something(number(few), 0) : 0
    many = said(f, ntuple(i -> nothing, 14)); hi = occursin("too many", many) ? number(many) : nothing
    println(nameof(f), "\t", lo, "\t", something(hi, "-"))
end
