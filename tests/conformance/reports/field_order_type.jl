# A memory order that isn't a symbol (#3307): rc2's `TypeError` from `setfield!`, before it looks at the field.
mutable struct P
    x::Int
end
p = P(1)
setfield!(p, :x, 2, 1)
