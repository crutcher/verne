# Construct the tuple type after another tuple type (#4037).
struct A end
struct B end
Tuple{A}
t = Tuple{B}
println(t === Tuple{B}, " ", t)
