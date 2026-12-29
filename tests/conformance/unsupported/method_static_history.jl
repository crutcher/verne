# A call without a contribution to T can reuse the earlier call's result in rc1.
# Lifted by: #1151
warm(::Tuple{Vararg{T}}...) where {T<:Real} = T
println(warm((),(1,),()))
println(warm((),(),()))
