# A `TypeVar` where a `Bool` is wanted (#2518, #2585): rc1 names its type, `TypeVar`.
T = TypeVar(:T)
if T
    println(1)
end
