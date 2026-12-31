# Construct the tuple type without first constructing another tuple type (#4037).
struct A end
struct B end
t = Tuple{B}
println(t === Tuple{B}, " ", t)
