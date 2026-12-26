# Draws functions of Julia's Base by lot, for `lot`:  julia -O1 --startup-file=no draw.jl SEED COUNT
# In the hat: every exported function of Base with a method for one or two arguments out of Int64, Bool, Char, String and Vector{Int64}, once for each method,
# that returns a plain value (a number, a Bool, a Char, a String, a vector or tuple of them), reaches no C function in Julia's own optimized code (but for the message of an exception), and does some
# work: at least 12 statements there, with all that it calls. Without this last rule half of the hat were functions such as `>(5)`, which would flatter us.
using Random
const T = Any[Int64, Bool, Char, String, Vector{Int64}]
const PLAIN = Union{Int64, UInt64, Float64, Bool, Char, String, Vector{Int64}}
const WORK = Ref(0)
function reaches_c(f, ts, seen = Set{Any}(), depth = 0)
    depth > 60 && return true
    for (ci, _) in code_typed(f, ts; optimize = true)
        walk(ci, seen, depth) && return true
    end
    false
end
function walk(ci, seen, depth)
    WORK[] += count(s -> s isa Expr || s isa Core.PhiNode || s isa Core.GotoIfNot, ci.code)
    for (i, s) in enumerate(ci.code)
        ci.ssavaluetypes[i] === Union{} && continue      # it throws: what builds the message may use C
        s isa Expr && s.head === :(=) && (s = s.args[2])
        s isa Expr || continue
        s.head === :foreigncall && return true
        if s.head === :invoke
            mi = s.args[1]; mi isa Core.CodeInstance && (mi = mi.def); mi isa Core.MethodInstance || return true
            mi in seen && continue; push!(seen, mi); depth > 60 && return true
            r = Base.code_typed_by_type(mi.specTypes; optimize = true); isempty(r) && return true
            for (c, _) in r; c isa Core.CodeInfo || return true; walk(c, seen, depth + 1) && return true; end
        elseif s.head === :call
            g = s.args[1]; g isa GlobalRef && (g = getglobal(g.mod, g.name)); g isa Core.BindingPartition && (g = Base.partition_restriction(g))
            g isa Core.Builtin || g isa Core.IntrinsicFunction || return true      # a call whose method isn't known beforehand
        end
    end
    false
end
hat = Dict{Any,Any}()
for n in sort(names(Base))
    isdefined(Base, n) || continue; f = getglobal(Base, n); f isa Function && !(f isa Core.Builtin) && !startswith(string(n), "@") || continue
    for ts in Any[Any[(a,) for a in T]; vec(Any[(a, b) for a in T, b in T])]
        hasmethod(f, Tuple{ts...}) || continue
        m = try which(f, Tuple{ts...}) catch; continue end
        r = try Base.return_types(f, Tuple{ts...}) catch; continue end
        (length(r) == 1 && isconcretetype(r[1]) && (r[1] <: PLAIN || r[1] <: Tuple{Vararg{PLAIN}} && r[1] !== Tuple{})) || continue
        haskey(hat, m) && continue
        WORK[] = 0
        c = try reaches_c(f, Tuple{ts...}) catch; true end
        c || WORK[] < 12 || (hat[m] = (n, ts, r[1], basename(string(m.file)), m.line, WORK[]))
    end
end
all = sort(collect(values(hat)); by = x -> (string(x[1]), string(x[2])))
println("# ", length(all), " in the hat, seed ", ARGS[1])
for (i, x) in enumerate(shuffle(Xoshiro(parse(Int, ARGS[1])), all)[1:min(end, parse(Int, ARGS[2]))])
    println(i, "\t", x[1], "(", join(("::" * string(t) for t in x[2]), ", "), ")\t-> ", x[3], "\t", x[4], ":", x[5], "\t", x[6], " statements")
end
