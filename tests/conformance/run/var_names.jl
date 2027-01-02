# Names that aren't identifiers (#4640): one in `var"…"` wherever Julia can't read it back bare, an operator and a name
# with a suffix bare. A function's type and its value, a struct, its instances and a type's variable print it alike.
struct Q{T}
    x::T
end
var"c.d"(x::Int) = x
var"p(q"(x::Int) = x
var"typeof("(x::Int) = x
var"x{y"(x::Int) = x
var"a\"b"(x::Int) = x
var"end"(x::Int) = x
var"::"(x::Int) = x
var"="(x::Int) = x
var"&&"(x::Int) = x
var"->"(x::Int) = x
var"+="(x::Int) = x
⊕(x::Int) = x
+₁(x::Int) = x
var"#x"(x::Int) = x
var"@m"(x::Int) = x
for f in (var"c.d", var"p(q", var"typeof(", var"x{y", var"a\"b", var"end", var"::", var"=", var"&&", var"->", var"+=",
          ⊕, +₁, var"#x", var"@m")
    println(f, " ", typeof(f), " ", Q{typeof(f)})
    println(Q(f))
    println((f, 1), " ", (a = f,))
end

struct var"a b"{T}
    x::T
end
struct var"s{t"{T}
    x::T
end
struct ⊗{T}
    x::T
end
struct var"||"{T}
    x::T
end
struct var".+"
    x::Int
end
println(var"a b", " ", Q{var"a b"}, " ", Tuple{var"a b", Int}, " ", var"a b"(1))
println(var"s{t", " ", Q{var"s{t"}, " ", Tuple{var"s{t", Int}, " ", var"s{t"(1))
println(⊗, " ", Q{⊗}, " ", Tuple{⊗, Int}, " ", ⊗(1))
println(var"||", " ", Q{var"||"}, " ", Tuple{var"||", Int}, " ", var"||"(1))
println(var".+", " ", Q{var".+"}, " ", Tuple{var".+", Int})

println(Q{var"a b"} where var"a b" <: Integer)
println(Tuple{⊕, ⊕} where ⊕)
println(Tuple{var"=", var"="} where var"=")

# A bound that is a `where` type is in parentheses, unless it prints as a name.
println(Q{T} where T <: Type)
println(Q{T} where T >: Type)
println(Q{T} where T <: (Q{S} where S <: Integer))
println(Q{T} where T <: Q)
println(Q{T} where T <: AbstractVector)

module M
var"a b"(x::Int) = x
struct var"c d"
    x::Int
end
end
println(M.var"a b", " ", typeof(M.var"a b"), " ", M.var"c d", " ", M.var"c d"(1))
