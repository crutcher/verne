# An update evaluates the computed receiver ms[1] once (#3668).
mutable struct M
    x
end
ms = (M(1), M(2))
ms[1].x += 1
println(ms)
