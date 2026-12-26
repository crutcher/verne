# A printed open tuple type keeps its named upper bound.
# Lifted by: #2450
println(Tuple{T} where T<:Integer)
