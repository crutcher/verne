# Base's `==` of tuples asks `==` of their members, here `==(::AbstractIrrational, ::AbstractIrrational)`, `false`:
# a builtin that answered by `===` would print `true` (#4638).
struct Tau <: AbstractIrrational end
println((Tau(),) == (Tau(),))
