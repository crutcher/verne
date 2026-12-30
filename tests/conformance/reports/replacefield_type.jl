# `replacefield!`'s new value of the wrong type for the field (#3307) is rc2's `TypeError`, naming the builtin.
mutable struct M
    @atomic a::Int
end
m = M(1)
println(replacefield!(m, :a, 1, "x", :sequentially_consistent))
