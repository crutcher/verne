# Lifted by: #2045
# Base's `(c::ComposedFunction)(x...; kw...)` takes any keywords as `Base.Pairs`, which there are none of yet.
f(x; y=1) = x + y
println((string ∘ f)(1; y=2))
