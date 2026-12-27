# Read just the declarations. Keep the same code across runs of each order.
@assert VERSION == v"1.14.0-rc2" && Int === Int64
const prior, unrelated, side, order = ARGS
const source = readlines(joinpath(Sys.BINDIR, "..", "share", "julia", "test", "ambiguous.jl"))
Base.include_string(Main, join(source[1588:1590], "\n"))
which(NoLosersBit.f, (unrelated == "Int" ? Int : Int8,))

const lines = source[order == "ABC" ? (1143:1147) : (1173:1177)]
const x = order == "ABC" ? 3 : 1
maybe(take, f, x) = take ? f(x) : nothing
# Stay at top level. Compiling a caller can affect even the untaken arm.
insert!(lines, 4, """
if Main.prior in ("which", "other")
    @assert which(f, (Main.prior == "which" ? Int : Int8,)).line == (Main.order == "ABC" ? 2 : 3)
elseif Main.prior == "call"
    @assert f(Main.x) == (Main.order == "ABC" ? 1 : 3)
elseif Main.prior == "skip"
    @assert Main.maybe(false, f, Main.x) === nothing
end
""")
Base.include_string(Main, join(lines, "\n"))
const f = order == "ABC" ? AmbigCycle3.f : AmbigCycle3Reorder.f

@noinline left(f, x)  = (Base.tls_world_age(), f(x))
@noinline right(f, x) = (Base.tls_world_age(), f(x))
function failure(e, w)
    @assert e isa MethodError && e.f === f && e.args === (x,) && e.world == w
    :ME
end
function probe(g, w)
    try
        age, result = g(f, x)
        @assert age == w
        result
    catch e
        failure(e, w)
    end
end

# Measure one fresh binding. Then reuse all slots across the experiment.
w = v = direct = warm = a = b = nothing
w = Base.get_world_counter()
again = nothing
@assert Base.tls_world_age() == w + 1
w = Base.get_world_counter()
@assert Base.tls_world_age() == w
direct = try f(x) catch e; failure(e, w) end
warm = probe(side == "L" ? left : right, w)
@assert Base.tls_world_age() == w
Base.include_string(Main, source[1595])
v = Base.get_world_counter()
@assert Base.tls_world_age() == v == w + 1
a = probe(left, v)
b = probe(right, v)
again = try f(x) catch e; failure(e, v) end
@assert a == probe(left, v) && b == probe(right, v) && Base.tls_world_age() == v

# Inspect the definitions after observing the calls, outside exact lookup.
function audit()
    ms = Method[]
    Base.visit(Core.methodtable) do m
        m.module === parentmodule(f) && m.name === :f && push!(ms, m)
    end
    sort!(ms, by=m -> m.primary_world)
    @assert length(ms) == 3 && all(m -> m.primary_world <= w && Tuple{typeof(f),Int} <: m.sig, ms)
    A, B, C = order == "ABC" ? ms : ms[[1,3,2]]
    for (u, t) in ((A,B), (B,C), (C,A))
        @assert Base.morespecific(u,t) && !Base.morespecific(t,u)
    end
    join(map(m -> m.primary_world, ms), ",")
end
println(join((order, prior, unrelated, side, audit(), w, direct, warm, v, a, b, again), "  "))
