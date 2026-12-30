# A `let` with bindings on the right side (#3538, layer 5): rc2 (JuliaLowering's `expand_let`) declares
# the global after the first binding's value. A method `z` defined in a later binding is the `let`'s own
# local; a method `x` defined in the first binding's value comes before the declaration, so the
# assignment then fails on the function's constant.
z = let a = (println(2); 5), b = (z() = 1; 6)
    a + b
end
println(z)
x = let a = (x() = 1; 5)
    a + 1
end
println(x)
