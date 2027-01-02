# A program's own type under `AbstractIrrational`: Base's `==(::AbstractIrrational, ::AbstractIrrational)` is
# `false`, also of one value with itself, so no builtin may answer by `===` first (#4545).
struct Tau <: AbstractIrrational end
println(Tau() == Tau(), " ", Tau() != Tau(), " ", isequal(Tau(), Tau()))
println(Tau() === Tau())
x = Tau()
println(x == x, " ", x != x)
# One under the program's own abstract types has only `==(x, y)`, which is `===`.
abstract type Own end
struct Plain <: Own end
println(Plain() == Plain(), " ", Plain() != Plain(), " ", isequal(Plain(), Plain()))
println((Plain(), 1) == (Plain(), 1), " ", (Plain(), 1) != (Plain(), 2))
