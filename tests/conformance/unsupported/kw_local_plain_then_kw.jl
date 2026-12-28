# A local function with a plain method and then a keyword one (#3347): its keyword body is made after the
# function's value, so rc2 holds it in the function's closure in a `Core.Box`, which Verne doesn't lower yet.
# Before #3347 the keyword body's signature read `typeof(f)` as a global, an `UndefVarError` (a wrong answer).
# Lifted by: #1658
println(1)
let f
    f() = 0
    f(a; y=1) = y
    println(f(2; y=5))
end
