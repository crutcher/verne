# Base's `error(msg...)` (#2978): rc1's own method from the small prelude (`base/error.jl:47-57`), whose
# `s::Vararg{Any,N} where {N}` signature lowers as `s::Any...`. One string is the message as it is.
f(n) = n < 0 ? error("n must be at least 0") : n
println(f(1))
f(-1)
