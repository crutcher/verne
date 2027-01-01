# The same after a parameter written out, in a struct's own inner constructor with a splat in the middle.
# Lifted by: #1704
struct P{A, B}
    a::A
    P(a, ts) = new{Int, ts...}(a)
end
println(P(1, (String,)))
