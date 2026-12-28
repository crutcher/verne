# The second run finds the number 2 in place of an object.
const edge = Ref{Any}(nothing)
const target = Ref(7)
edge[] = target
function t001()
    first = edge[] === target
    edge[] = 2
    first
end
