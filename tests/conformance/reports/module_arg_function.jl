# A user module's function as an argument with no method (#2353): its type is `typeof(Main.M.g)`.
module M
f(x::Int) = x
g() = 1
end
M.f(M.g)
