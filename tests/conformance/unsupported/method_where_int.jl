# A method with static parameters of a type whose calls a builtin answers (#2915): Julia calls the method and
# prints 7, but Verne's `Int64` would never look at it.
# Lifted by: #1236
println("before")
(::Type{Int})(x::T) where {T<:String} = 7
println(Int("a"))
