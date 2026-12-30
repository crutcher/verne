# A printed open tuple type keeps its named upper bound.
println(Tuple{T} where T<:Integer)
