# Lifted by: #2462
# `!` of a composed function beside Base's `!(f::ComposedFunction{typeof(!)})`: dispatch doesn't yet see that `typeof(sin)`
# isn't `typeof(!)` in a partly applied struct type.
println((!(sin ∘ cos)) isa Function)
