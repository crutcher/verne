# No method for a `TypeVar` (#2518, #2585): rc1 writes its type as `TypeVar`, and lists the closest candidates.
g(x::Int) = 1
T = TypeVar(:T)
g(T)
