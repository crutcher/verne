# A method's `kwargs...` (#1851): the keywords it doesn't name, as Base.pairs of the NamedTuple.
# Lifted by: #1851
rest(x; k = 1, kws...) = (x, k, length(kws))
println(rest(1))
println(rest(1; k = 2, a = 3, b = 4))
