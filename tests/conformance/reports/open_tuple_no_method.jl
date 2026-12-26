# No method for an open tuple type (#2518, #2585): rc1 writes the argument as `Type{Tuple{T}}`, as its free
# variable keeps it from `Core.TypeEgal`.
g(x::Int) = 1
T = TypeVar(:T)
g(Tuple{T})
