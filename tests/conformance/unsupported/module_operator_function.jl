# A new function named by an operator in a user module (#2353): rc1 writes its type `typeof(Main.M.:⊕)`,
# with a colon that Verne's qualified names don't hold yet, so the definition is refused.
# Lifted by: #2798
println(1)
module M
⊕(a, b) = a
end
println(M.:⊕(1, 2))
