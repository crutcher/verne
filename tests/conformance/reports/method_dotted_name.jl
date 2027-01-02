# A callee that a qualified name could be taken from, and one with a brace (#4640): each is printed whole.
var"c.d"(x::Int) = x
var"c.d"("s")
