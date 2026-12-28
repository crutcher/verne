# Keyword methods (#1851) in a user module: the body method's name, `#f#kw_body#N`, is lowering's, and is
# declared in the module as in Main. Called from inside the module and through its path.
module M
scaled(x; by = 2) = x * by
twice(x) = scaled(x; by = 2) + scaled(x)
normalize(s; kwargs...) = s
end
println(M.scaled(3))
println(M.scaled(3; by = 4))
println(M.twice(5))
println(M.normalize)
