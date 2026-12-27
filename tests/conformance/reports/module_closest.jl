# A call with no method of a user module's function (#2353): its report names the function bare, and each
# closest candidate is defined in the module, `@ Main.M`.
module M
f(x::Int) = x
end
println(M.f(1))
M.f(1.5)
