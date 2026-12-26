# An ambiguous call of a user module's function (#2353): its report names the function bare, and each
# candidate is defined in the module, `@ Main.M`.
module M
f(x::Int, y) = 1
f(x, y::Int) = 2
end
M.f(1, 2)
