# The two rivals in the first test make observably different choices.
@assert IndexStyle(BitVector) === IndexLinear()
@assert invoke(IndexStyle, Tuple{Type{<:AbstractArray}}, BitVector) === IndexCartesian()

# A free variable does not prevent dispatch from observing a type object.
x = Base.StridedArray.body
@assert typeof(x) === UnionAll && Base.has_free_typevars(x)
@assert eltype(x) === Base.StridedArray.var
@assert invoke(eltype,Tuple{UnionAll},x) === Any
exact = Tuple{typeof(eltype), Core.Typeof(x)}
kind = Tuple{typeof(eltype), UnionAll}
special = only(m for m in methods(eltype) if exact <: m.sig && !(kind <: m.sig))
@assert special === which(eltype, Tuple{Core.Typeof(x)})
@assert Core.Typeof(x) isa Core.TypeEq && Base.has_free_typevars(Core.Typeof(x))
@assert typeof((eltype, x)) === kind
@assert !((eltype, x) isa special.sig)
println("Only the object matches ", special.sig)

# A sufficient test, using the whole method table. Treat any partial
# intersection as a reason not to borrow. Intersections, like subtyping,
# are Julia's answers and may be conservative.
function scan(q, k)
    @assert q <: k
    table = Method[]
    Base.visit(m -> push!(table,m), Core.methodtable)
    unique!(table)
    exact = filter(m -> q <: m.sig, table)
    broad = filter(m -> k <: m.sig, table)
    touching = filter(m -> typeintersect(k,m.sig) !== Union{}, table)
    @assert issubset(exact,touching)
    partial = setdiff(touching,broad)
    println(k, " matches ", length(broad), " with ", length(partial),
            " partial overlaps. Object matches ", length(exact))
    exact, broad, partial
end
let q = Tuple{typeof(getproperty), Core.Typeof(x), Symbol},
    k = Tuple{typeof(getproperty), UnionAll, Symbol}
    hits, broad, partial = scan(q,k)
    @assert isempty(partial) && hits == broad
    @assert Set(m.sig for m in hits) ==
        Set([Tuple{typeof(getproperty),Type,Symbol}, Tuple{typeof(getproperty),Any,Symbol}])
end
let (hits, broad, partial) = scan(exact,kind)
    @assert special in partial && special in hits && !(special in broad)
end
