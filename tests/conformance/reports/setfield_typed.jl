mutable struct A
    x::Int
end
setfield!(A(1), :x, 2.0)
