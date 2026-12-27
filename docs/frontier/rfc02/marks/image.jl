# What the running Julia believes: every method of Base with a promise about its effects, and
# every statement and foreign call with one, read from the methods that were loaded, not from the
# text. The second way of counting for text.jl.
#
#   julia --startup-file=no image.jl
# Prints per promise: file, line, kind, name, signature, bits, what a program can pass (see `takes`).

"What a program can put in for `p`: `Any`, a `Type`, a type of its `own`, or only a `fixed` set of types."
const KINDS = Any[DataType, UnionAll, Union, typeof(Type.body)]
function takes(p, seen=Any[])
    p isa Core.TypeofVararg && return isdefined(p, :T) ? takes(p.T, seen) : "Any"
    p === Any && return "Any"
    p isa TypeVar && return any(q -> q === p, seen) ? "own" : (r = takes(p.ub, push!(seen, p)); r == "Any" ? "own" : r)
    p isa UnionAll && return takes(p.body, push!(seen, p.var))
    p isa Union && return worst(takes(p.a, seen), takes(p.b, seen))
    typeof(p) === typeof(Type.body) && !(p isa DataType) && return "Type"   # `Type{T}` is a kind of its own since 1.14
    p isa DataType || return "fixed"
    (Type.body isa DataType && p.name === Type.body.name || p in KINDS) && return "Type"
    p.name === Tuple.name && return p === Tuple ? "own" : isempty(p.parameters) ? "fixed" : reduce(worst, (takes(q, seen) for q in p.parameters))
    isabstracttype(p) && return "own"
    # a parameter that a program can choose freely, such as the elements of an array
    for q in p.parameters
        q isa TypeVar && (q.ub === Any || takes(q.ub, seen) != "fixed") && return "own"
        q isa Type && takes(q, seen) != "fixed" && return "own"
    end
    return "fixed"
end
const ORDER = ("fixed", "own", "Type", "Any")
worst(a, b) = ORDER[max(findfirst(==(a), ORDER), findfirst(==(b), ORDER))]

function each_method(f)
    if isdefined(Core, :methodtable)
        Base.visit(f, Core.methodtable)
    else
        Base.Core.Compiler
        for mt in Base.unique(Any[t.name.mt for t in all_types() if isdefined(t.name, :mt)])
            mt isa Core.MethodTable && Base.visit(f, mt)
        end
    end
end
function all_types()
    seen = Base.IdSet{Module}(); out = Any[Type.body, typeof(Union{})]
    function go(m)
        m in seen && return
        push!(seen, m)
        for n in names(m; all=true, imported=true)
            isdefined(m, n) && !Base.isdeprecated(m, n) || continue
            x = getfield(m, n)
            x isa Module ? go(x) : push!(out, Base.unwrap_unionall(x isa Type ? x : typeof(x)))
        end
    end
    foreach(go, values(Base.loaded_modules)); go(Core); go(Base)
    # closures and the like are reached by the types of the functions above only if named; add the rest
    return filter(t -> t isa DataType, out)
end

name_of(m) = string(m.name)
const LINE_CACHE = Dict()
"The line of statement `i` of the method, by the innermost scope that lies in the method's own file."
function line_of(m, ci, i)
    if isdefined(ci, :debuginfo)
        lines = Base.IRShow.buildLineInfoNode(ci.debuginfo, m, i)
        isempty(lines) ? Int(m.line) : Int(first(lines).line)
    else
        l = ci.linetable[ci.codelocs[i]]; Int(l.line)
    end
end

const SHIFT = isdefined(Core.Compiler, :NUM_IR_FLAGS) ? Core.Compiler.NUM_IR_FLAGS : 3
const MASK = UInt32(1) << 11 - UInt32(1)

function main()
    rows = Set{String}(); total = Ref(0)
    inbase(f) = !startswith(f, "/") && !startswith(f, "..") && !occursin("Compiler/src", f) && !startswith(f, "@")
    out(m, line, kind, bits) = begin
        sig = Base.unwrap_unionall(m.sig)
        ps = sig.parameters[2:end]
        t = isempty(ps) ? "fixed" : reduce(worst, (takes(p) for p in ps))
        push!(rows, join(replace.(string.((file(m), line, kind, name_of(m), m.sig, bits, t, m.module)), r"[\t\n]" => " "), '\t'))
    end
    file(m) = replace(string(m.file), r"^.*/share/julia/base/" => "", r"^\./" => "")
    each_method() do m
        inbase(file(m)) && (parentmodule(m) === Core || Base.moduleroot(parentmodule(m)) in (Base, Core)) || return
        total[] += 1
        b = Int(m.purity)
        b != 0 && out(m, Int(m.line), "method", b)
        isdefined(m, :source) && m.source !== nothing || return
        ci = Base.uncompressed_ir(m)
        last = (0, 0)
        for (i, x) in enumerate(ci.code)
            f = Int((ci.ssaflags[i] >> SHIFT) & MASK)
            if f != 0
                l = line_of(m, ci, i)
                (l, f) == last || out(m, l, "site", f); last = (l, f)
            end
            y = Meta.isexpr(x, :(=)) ? x.args[2] : x
            if Meta.isexpr(y, :foreigncall)
                cc = y.args[5]; cc = cc isa QuoteNode ? cc.value : cc
                cc isa Core.SimpleVector && (cc = cc[end])   # since 1.14 with the method in front
                if cc isa Tuple && length(cc) >= 2 && cc[2] isa Integer && !(cc[2] isa Bool) && cc[2] != 0
                    out(m, line_of(m, ci, i), "ccall", Int(cc[2]))
                end
            end
        end
    end
    println(stderr, "methods of Base read: ", total[])
    foreach(println, sort!(collect(rows)))
end
main()
