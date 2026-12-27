# Export just the new methods. Start after the occupied ranges in the
# checked image. Existing references into those ranges keep their meaning.
include(joinpath(@__DIR__, "../definition/tools/export.jl"))
const E = Export
const target, types, file, work, image = ARGS
const src = read(image, String)
counted(key) = length(split(split(split(src, "\n$key = [\n")[2], "\n]")[1], '\n'))
const next_module = counted("modules")
const scope = Core.eval(Main, :(module $(Symbol("Install", next_module)) end))
Base.include_string(scope, read(file, String), basename(file))
const name = Symbol(replace(target, r"^Base\." => ""))
const callee = getglobal(startswith(target, "Base.") ? Base : scope, name)
const argtypes = Tuple(t == 'i' ? Int64 : Bool for t in types)
const root = which(callee, argtypes)
root.module in (scope, Base) || error("unsupported method home ", root.module)
nameof(callee) == name || error("alias of ", nameof(callee))

E.begin_with_the_known()
const nt = counted("declarations")
resize!(E.DECLARED, nt)
for m in eachmatch(r"^typeof⟨(.+?)⟩ = named (\d+) empty$"m, src)
    n = Symbol(m[1])
    isdefined(Base, n) || continue
    f = getglobal(Base, n)
    f isa Function && parentmodule(f) === Base || continue
    id = parse(Int, m[2])
    occursin(Regex("  (a_function|a_builtin) '[^']+' 1.*  -- $id( |\\n)"), src) || continue
    E.NUMBER[typeof(f).name] = id
end
E.STARTS[] = maximum(parse(Int, m[1]) for m in eachmatch(r"\bstart (\d+)", src))
E.ROOM[] = maximum(parse(Int, m[1]) + 16 + 16cld(parse(Int, m[2]), 16)
    for m in eachmatch(r"at = some (\d+); bytes = (\d+);", src))
append!(E.MODULES, [Prelude, Core.Intrinsics, Export.Toy, Export, Base.IteratorsMD])
append!(E.MODULES, fill(Main, next_module - length(E.MODULES)))
root.module === scope && E.home(scope)

# Follow references to other functions in this file. This fragment only
# installs such helpers on Int64 and only when they have one fixed arity.
const todo = Method[root]
const bodies = E.Ran[]
for m in todo
    r = E.ran(m)
    push!(bodies, r)
    for (mod, n) in sort!(collect(r.mentions), by = x -> string(x))
        mod === scope || continue
        f = getglobal(mod, n)
        f isa Function || error("non-function global ", n)
        parentmodule(f) === scope || continue
        helper = only(methods(f))
        helper in todo || push!(todo, helper)
    end
end
const ds = [E.declare(t) for t in E.DECLARED[nt+1:end]]
all(d -> d.term isa E.App && d.term.head == "a_function", ds) || error("new non-function type")
length(E.OBJECTS) == length(bodies) || error("non-method heap objects")
length(E.MODULES) == next_module + (root.module === scope) || error("other module in body")
foreach(d -> E.whole(d.term), ds)
root.module === scope && E.whole(E.text(nameof(scope)))
foreach(r -> E.write_method(devnull, r), bodies)
E.COUNTING[] = false
open(io -> E.write_names(io), joinpath(work, "names"), "w")
open(joinpath(work, "methods"), "w") do io
    foreach(r -> E.write_method(io, r), bodies)
end
open(joinpath(work, "delta"), "w") do io
    if root.module === scope
        println(io, "modules\t('", nameof(scope), "', 2)")
        println(io, "events\tuses ", next_module, " 1")
    end
    for d in ds
        println(io, "declarations\t", E.whole(d.term))
    end
    for o in E.OBJECTS
        println(io, "objects\t(start ", o.start, ", record { type = Method; at = some ", o.at, "; bytes = 0; cells = [] })")
    end
    for (mod, n) in sort!(unique([p for r in bodies for p in r.mentions]), by = string)
        mod in (Core, Base) || continue
        f = getglobal(mod, n)
        if f isa Core.IntrinsicFunction
            println(io, "intrinsic\t", E.home(mod), '\t', E.whole(E.text(n)), '\t', reinterpret(UInt32, f))
        end
    end
    for r in bodies
        m = r.method
        println(io, "binding\t", E.home(m.module), '\t', E.whole(E.text(m.name)), '\t', E.whole(E.ty(typeof(getglobal(m.module, m.name)))))
    end
    for r in bodies
        println(io, "events\tadds ", r.name)
    end
end

# Write expected type and raw bits separately from all proof inputs.
edges(::Type{Int64}) = Int64[0, 1, 2, 3, 2^32, typemax(Int), typemin(Int), typemin(Int)+1, -2, -1]
edges(::Type{Bool}) = [false, true]
bits(x::Int64) = reinterpret(UInt64, x)
bits(x::Bool) = Int(x)
open(joinpath(work, "oracle"), "w") do io
    for xs in Iterators.product(edges.(argtypes)...)
        v = callee(xs...)
        v isa Union{Bool, Int64} || error("unsupported result ", typeof(v))
        println(io, join((bits.(xs)..., Int(v isa Bool), bits(v)), " "))
    end
end
