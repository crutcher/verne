# An interpolated docstring (#2133): Julia's `Docs` evaluates its parts when it documents what follows,
# after the definition and in order, their values dropped; the statement's value is the definition's.
# On a name or a signature alone, the parts run and the value is `nothing` in Verne (a `Docs.Binding` in
# Julia, #2419), so this program doesn't print one. A part that throws leaves the definition made.
println(1)
"Version $(1 + 1)."
f(x) = x
println(f(2))

"a $(print("p1 ")) b $(print("p2 "))"
f2(x) = x + 1
println(f2(2))

# The definition is made before the parts run.
"$(print(g(1)))"
g(x) = 5
println()

v = begin
  "$(print("v "))"
  m(x) = 7
end
println(v(0))

"$(print("alone "))"
none_such(x::Int)
println()

x = 3
"x is $x and $(x + 1)"
h() = x
println(h())

"""
Triple $(print("t ")) quoted
"""
struct S
  a
end
println(S(4).a)

"$(print("c "))"
const K = 6
println(K)

"$(print("y "))$(print(y))"
y = 8
println()

"$(print(k(1)))$(1 ÷ 0)$(print("never"))"
k(x) = 9
