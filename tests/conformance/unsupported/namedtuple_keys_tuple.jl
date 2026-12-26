# `keys` of a tuple: rc1 gives `Base.OneTo(2)`, a range type Verne has no value for yet (R1014).
# Lifted by: #2044
println(1)
println(keys((1, 2)))
