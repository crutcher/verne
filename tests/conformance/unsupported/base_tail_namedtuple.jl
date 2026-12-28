# `Base.tail` of a NamedTuple (#3298): the prelude holds `tail`'s Tuple methods but not namedtuple.jl's, so
# Verne's call finds no method. The `MethodError` would list only the candidates Verne holds, where rc2 runs
# the call, so it is refused (R101), not reported.
# Lifted by: #3031
println(1)
println(Base.tail((a = 1, b = 2.0)))
