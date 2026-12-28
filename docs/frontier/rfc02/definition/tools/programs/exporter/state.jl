# The second run finds a value of another type, with the same number in it.
struct Left
    n::Int
end
struct Right
    n::Int
end
const box = Ref{Any}(Left(0))
function t001()
    first = box[] isa Left
    box[] = Right(0)
    first
end
