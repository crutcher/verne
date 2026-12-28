# `x::Vararg{T}` takes the rest of a call's arguments, as `x::T...` does (#2978); and `x::Vararg{T,N}`
# whose count `N` nothing else names is the same method, since `Tuple{…, Vararg{T,N}} where N` is
# `Tuple{…, Vararg{T}}` (rc1's `error` is written so).
count_ints(xs::Vararg{Int}) = length(xs)
println(count_ints())
println(count_ints(1, 2, 3))
firsts(x, ys::Vararg{Any,N}) where {N} = (x, ys)
println(firsts(1))
println(firsts(1, "a", 2.5))
typed(x::T, ys::Vararg{Int,N}) where {T, N} = (T, ys)
println(typed(true, 4, 5))
unnamed(::Vararg{Bool,N}) where N = "bools"
println(unnamed())
println(unnamed(true, false))
println(error)
println(typeof(error))
