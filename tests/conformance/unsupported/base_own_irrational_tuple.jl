# Lifted by: #4424
# Base's `==` of tuples asks `==` of their members, here `==(::AbstractIrrational, ::AbstractIrrational)`, `false`:
# a builtin that answered by `===` would print `true`. Base's own `_eq` has a method that Verne lacks.
struct Tau <: AbstractIrrational end
println((Tau(),) == (Tau(),))
