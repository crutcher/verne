# A property method that returns the field unchanged exposes an accidental
# call without relying on what exception a particular compiler might drop.
module Reads
const hits = Ref(0)
struct Item{T}
    x::T
end
struct Empty end
mutable struct Cell
    x::Int
end

for T in (Item, Item{Int}, Item{Float64}, Empty, Cell)
    @eval Base.getproperty(t::Type{$T}, s::Symbol) = (hits[] += 1; getfield(t, s))
end

function measure()
    T = Item{Int}
    cases = ((ismutable, T(1)), (ismutabletype, Item), (isstructtype, T),
             (isprimitivetype, T), (isbitstype, T), (Base.isdispatchtuple, T),
             (isconcretetype, T), (isabstracttype, Item), (supertype, T),
             (typejoin, T, Item{Float64}), (eltype, Tuple{T,Int}),
             (fieldcount, T), (fieldtypes, T), (fieldnames, T),
             (isconst, Cell, :x), (Base.isfieldatomic, Cell, :x),
             (Base.issingletontype, Empty), (nameof, T), (parentmodule, T),
             (Base.datatype_alignment, T), (sprint, show, T))
    @assert Base.invokelatest(getproperty, T, :name) === getfield(T, :name)
    @assert hits[] > 0
    indirect = 0
    for (f, args...) in cases
        hits[] = 0
        Base.invokelatest(f, args...)
        n = hits[]
        if n != 0
            println(nameof(f), " ", n)
            indirect += 1
        end
    end
    println("Reflection and display calls reaching getproperty: ", indirect, "/", length(cases))
    return indirect
end
end

let count = Reads.measure()
    "--check" in ARGS && @assert count == 0
end

# Repeat the effects examples from issue 3130. Only the outer observation uses
# invokelatest. The calls inside f, g and h are subject to ordinary optimization.
module Effects
struct Circle end
Base.getproperty(::Type{Circle}, s::Symbol) = s === :name ? "circle" : getfield(Circle, s)
f(x) = (ismutable(x[]); "goes on")
g() = try
    eltype(Tuple{Circle,Int})
catch
    "caught"
end

const hits = Ref(0)
struct Square
    side::Int
end
Base.getproperty(::Type{Square}, s::Symbol) = (hits[] += 1; getfield(Square, s))
h() = (fieldcount(Square); hits[])

function observe(call, args...)
    try
        Base.invokelatest(call, args...)
    catch ex
        ex isa InterruptException && rethrow()
        typeof(ex)
    end
end

function check()
    @assert Circle.name == "circle"
    before = h()
    delta = h() - before
    result = (observe(ismutable, Circle()), observe(f, Ref{Any}(Circle())), observe(g), delta)
    println("Effects examples: ", result)
    "--check" in ARGS && @assert result === (false, "goes on", Any, 0)
end
end
Effects.check()
