# Base's `(c::ComposedFunction)(x...)` and its constructors are over open types. A union's constructor is none of
# theirs, so its calls stay decided (#4641).
println(Union{Int, Bool}(1))
T = Union{Int, Bool}
println(T(true))
