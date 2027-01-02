# A name that isn't an identifier prints as `var"…"`, so that the output reads back (#4640): a type's, a value's, a
# callee's in a `MethodError`, a function's inside another value and in its type; not in its own `println`.
struct var"a b"{T}
    x::T
end
struct P{T}
    x::T
end
println(var"a b")
println(var"a b"{Int})
println(var"a b"(1))
println((var"a b"(1), P(var"a b"(2))))
println(P{var"a b"})
println(string(var"a b"(1.5)))
var"k l"(x) = x
println(var"k l")
struct W
    f
end
println(typeof(var"k l"))
println(P(var"k l"))
println((W(var"k l"), var"k l"))
println(Tuple{typeof(var"k l"), Int})
println(P(W))
