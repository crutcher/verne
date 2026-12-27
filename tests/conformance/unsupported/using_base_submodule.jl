# `using` of a module inside Base (#2354, layer 2): Verne holds none of Base's own modules
# (`Base.Iterators`, `Base.Ryu`, `Base.Checked`), so the path is refused.
# Lifted by: #2845
println(1)
using Base.Iterators
println(collect(take(1:5, 2)))
