# Compare the family in #2886 at either side of the one-tag boundary.
D = Tuple{T,T} where T
for (i,U) in enumerate((Union{},Int,Tuple{S} where S<:Int,Union{Int,Float64},Real,Any))
    A = Tuple{T,T} where {S<:U,T>:S}
    println((i, A <: D, D <: A, (1,2.0) isa A))
end
