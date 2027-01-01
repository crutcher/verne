# Compares src/Codelocs.antt with Julia's own packing:
#     julia tools/codelocs.jl > DIR/src/Smoke.antt, then check DIR as a project that requires `julia`
# 60 lists of statements, drawn so that each size of number occurs: none, one, two and four bytes, and statements without a place.
using Random
const r = Xoshiro(20270101)
pack(first, v) = ccall(:jl_compress_codelocs, Any, (Int32, Any, Csize_t), first, v, div(length(v), 3))::String
num(top) = rand(r) < 0.2 ? 0 : rand(r, 0:top)
list(xs) = isempty(xs) ? "[]" : string("(", join(xs, " ∷ "), " ∷ [])")
println("""
-- Written by tools/codelocs.jl from Julia $VERSION's answers.
from std.List use List, [], ◌∷◌
from std.Path use ◌≡◌, refl
from julia.Codelocs use Loc, compressed
""")
for i in 1:60
    tops = (rand(r, (0, 1, 40, 253, 254, 255, 256, 70000, 2^31 - 2)), rand(r, (0, 0, 3, 254, 255, 65534, 65535)), rand(r, (0, 9, 254, 255, 300, 70000)))
    v = Int32[num(t) for _ in 1:rand(r, 0:5) for t in tops]
    first = rand(r, (-1, 0, 1, 7, 1000))
    locs = ["record { place = $a; file = $b; inner = $c }" for (a, b, c) in Iterators.partition(v, 3)]
    println("case$i : compressed $(max(first, 0)) ", list(locs), " ≡ ", list(codeunits(pack(Int32(first), v))), "\ncase$i = refl\n")
end
