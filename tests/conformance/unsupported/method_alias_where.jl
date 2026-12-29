# The same in a module, with a static parameter, and a constant that holds a type (#2915): Julia prints 7.
# Lifted by: #1236
module M
const J = Int
println("before")
J(x::String, y::T) where {T} = 7
end
println(Int("a", 1))
