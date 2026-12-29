# A method of a builtin's type whose first argument is the rest's (#2915): it takes the call without arguments
# too, which Verne's `Int64` would answer itself. Julia prints 7.
# Lifted by: #1236
struct A end
println("before")
(::Type{Int})(x::A...) = 7
println(Int())
