# A function whose name has a `#` is an anonymous one to Julia, and its type prints by its own name (#4640).
var"##x"(x::Int) = x
var"##x"("s")
