# A successful call, an ambiguous call and a miss need different checks.
@assert VERSION == v"1.14.0-rc1"
f(x) = 1
f(::Int) = 2
@assert (f("a"), f(1), f(true)) == (1,2,1)
firstwinner = which(f, (Int,))
@assert firstwinner !== which(f, (String,))

# Each addition can change what a previously seen argument does.
cross(::Int, ::Any) = 3
@assert cross(1,1) == 3
cross(::Any, ::Int) = 4
@assert cross("s",1) == 4 && cross(1,"s") == 3
ambiguous = try
    cross(1,1)
    false
catch e
    e isa MethodError && e.f === cross && occursin("ambiguous", sprint(showerror,e))
end
@assert ambiguous
cross(::Int,::Int) = 5
@assert cross(1,1) == 5
println("Same pair after additions: 3, ambiguous, 5")

# The array head alone does not rule out an applicable method.
deep(x) = 1
deep(::Array{Int,C}) where {A,B<:A,C<:B} = 2
@assert (deep(Float64[]),deep(Int[])) == (1,2)

# Retain the version for which an absence was established.
struct N end
old = Base.get_world_counter()
@assert !hasmethod(length,Tuple{N})
Base.length(::N) = 9
@assert Base.invokelatest(length,N()) == 9
@assert !hasmethod(length,Tuple{N};world=old)
println("Array head needs element type. A miss at the old world survives only there.")

# A nonempty keyword call can bypass the positional winner.
k(x; y=0) = :general
k(::Int) = :int
@assert (k(1),k(1;NamedTuple()...),k(1;y=0),k(1;(y=0,)...)) == (:int,:int,:general,:general)
println("Positional and empty keywords choose Int, supplied keywords choose the fallback")

# A dedicated method for equal parameters takes calls away from an
# unchanged fallback. Different parameters keep selecting that fallback.
struct Box{T} end
combine(::Box, ::Box) = 1
old_method = which(combine,(Box{Int},Box{Int}))
combine(::Box{T}, ::Box{T}) where T = 2
@assert combine(Box{Int}(),Box{Int}()) == 2
@assert combine(Box{Int}(),Box{Bool}()) == 1
@assert which(combine,(Box{Int},Box{Bool})) === old_method
@assert invoke(combine,Tuple{Box,Box},Box{Int}(),Box{Int}()) == 1
println("The bypassed method remains callable by explicit invoke")
