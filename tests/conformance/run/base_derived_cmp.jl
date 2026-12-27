# `!=`, `>`, `>=`, `≠` and `≥` from Base's own source (#2730, #2748): rc1's one-line methods, which call
# `!`, `==`, `<` and `<=`, so every kind of value those compare is compared here.
println(1 != 2, " ", 2 != 2, " ", 1 ≠ 1.0, " ", NaN != NaN, " ", 0.0 != -0.0)
println(2 > 1, " ", 1 > 2, " ", 1.5 > 1, " ", NaN > 1.0, " ", true > false)
println(2 >= 2, " ", 1 >= 2, " ", 3 ≥ 2.5, " ", NaN >= NaN, " ", -0.0 >= 0.0)
println("b" > "a", " ", "ab" >= "abc", " ", 'b' > 'a', " ", "x" != "x")
println((1, 2) > (1, 1), " ", (1, 2) >= (1, 2), " ", (1, 2) != (1, 2.0), " ", (1, 3) ≥ (2, 0))
println(big(3) > 2.5, " ", 2.5 > big(3), " ", big(2) >= 2, " ", Int8(3) > UInt8(2), " ", 0x03 >= -1)
nt = NamedTuple{(:a,), Tuple{Int64}}((1,))
println(nothing != nothing, " ", :a != :b, " ", nt != nt)
println(typeof(!=), " ", typeof(>), " ", (≠) === (!=), " ", (≥) === (>=))
println((!=), " ", (>), " ", (>=))
f(x) = x > 0 ? "pos" : x >= 0 ? "zero" : "neg"
println(f(3), " ", f(0), " ", f(-2))
g(a, b) = a != b
println(g(1, 2), " ", g("a", "a"))
t = 0
for i in 1:10
    if i > 5 && i ≠ 7
        global t += i
    end
end
println(t)
