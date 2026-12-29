# julia -O1 --startup-file=no --threads=1 -C x86-64 tools/test_type_names.jl
using Test
include("export.jl")

function visit_counts(t)
    names = IdDict{Core.TypeName,Int}()
    Export.type_names(t) do n
        names[n] = get(names, n, 0) + 1
    end
    names
end

@testset "A shared variable contributes its bounds once per walk" begin
    t = AbstractFloat
    for n in 1:30
        t = Ref{X} where X<:t
        names = visit_counts(t)
        @test length(names) == 2
        @test names[AbstractFloat.name] == 1
        @test names[Base.unwrap_unionall(Ref).name] == n
    end
    a = TypeVar(:X, Int, Real)
    b = TypeVar(:X, String, AbstractString)
    names = visit_counts(Tuple{a, b, a, b})
    for u in (Int, Real, String, AbstractString)
        @test names[u.name] == 1
    end
    @test visit_counts(Tuple{a, b, a, b}) == names
end

# Equal type values may carry different binders. Discovery records the last
# representative of an IdSet entry, even when it has seen an equal one.
@testset "Repeated observations keep the latest binder" begin
    t = Export.Trace()
    x = TypeVar(:T)
    b = UnionAll(x, Array{x,1})
    @test b === Vector
    @test b.var !== Vector.var
    for v in (Vector, b, Vector)
        frame = (; pc=2, ssa=Any[v], code=(; method=nothing, info=(; code=Any[nothing,nothing])))
        Export.look((; frames=[frame]), t)
        @test only(filter(y -> y === Vector, collect(t.seen))).var === v.var
    end
    @test Export.type_names(identity, Matrix{Int}) === nothing
end

@testset "Dispatch keys keep actual type arguments at every arity" begin
    for f in (identity, Vector, Int, +), n in 0:6
        args = Any[Vector.body, Vector.var, Union{Bool,Int}, 1, false, ()][1:n]
        @test Export.K.dispatch_key(f, args) === Tuple{Core.Typeof(f),Any[Core.Typeof(a) for a in args]...}
    end
end

# Setup methods must not get a reference to the private traversal set.
module SetAccess
const hits = Ref(0)
function Base.in(t::TypeVar, s::Base.IdSet{TypeVar})
    hits[] += 1
    haskey(s, t)
end
function Base.push!(s::Base.IdSet{TypeVar}, t::TypeVar)
    hits[] += 1
    invoke(push!, Tuple{Base.IdSet,Any}, s, t)
end
end
@testset "The traversal set predates user methods" begin
    t = TypeVar(:Probe, Int, Real)
    input = Tuple{t,t}
    SetAccess.hits[] = 0
    names = visit_counts(input)
    @test SetAccess.hits[] == 0
    @test names[Int.name] == names[Real.name] == 1
    s = Base.IdSet{TypeVar}()
    push!(s, t)
    @test t in s
    @test SetAccess.hits[] == 2
end
