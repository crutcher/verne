# A method that a `try` calls makes a global and then throws: the `catch` block runs in the `try`'s world, where
# nothing bound `zz`, and the next statement reads it. Verne refuses the catch, as where the `try` itself makes
# the global, and so does `reval` (#2813).
# Lifted by: #3140
function f(x)
    Core.declare_const(Main, :zz, x)
    error("boom")
end
try
    f(5)
catch
    println("caught")
end
println(zz)
