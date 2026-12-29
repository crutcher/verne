# The two calls from Julia 1.14.0-rc1 test/core.jl:277–280.
pick(::DataType) = '1'
pick(::Union{Type{T}, T}) where {T} = '2'
println(pick(Union{Tuple{Int32}, Tuple{Int64}}))
println(pick(Tuple{Union{Int32, Int64}}))
