# `swapfield!` of an undefined field (#3307) stores the new value, then throws rc2's `UndefRefError`.
mutable struct M
    @atomic c
    M() = new()
end
m = M()
println(swapfield!(m, :c, 1, :sequentially_consistent))
