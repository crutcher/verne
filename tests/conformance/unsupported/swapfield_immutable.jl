# `swapfield!` of an immutable struct (#3307): rc2's error names `swapfield!`, which Verne doesn't write yet (R2058).
# Lifted by: #3307
struct I
    x::Int
end
try
    swapfield!(I(1), :x, 2)
catch e
    println(e)
end
