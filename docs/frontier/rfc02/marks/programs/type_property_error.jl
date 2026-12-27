# A type with a property `name` of its own, as `Shape.name`. All other names go on as usual.
struct Shape end
Base.getproperty(::Type{Shape}, s::Symbol) = s === :name ? "a shape" : getfield(Shape, s)

show_(f) = try string(Base.invokelatest(f)) catch e; string("THROWS ", nameof(typeof(e))) end
const X = Ref{Any}(Shape())
drop() = (ismutable(X[]); "goes on")
println("ismutable, unused: ", show_(drop))
const T = Ref{Any}(Tuple{Shape,Int})
check() = try string(eltype(Tuple{Shape,Int})) catch; "caught" end
println("eltype in a try: ", show_(check))
