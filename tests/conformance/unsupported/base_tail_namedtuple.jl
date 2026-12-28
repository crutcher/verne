# `Base.tail` of a NamedTuple (#3298): the prelude holds `tail`'s Tuple methods but not namedtuple.jl's, so
# Verne's call finds no method. The `MethodError` would list only the candidates Verne holds, where rc2 runs
# the call. Dispatch is refused there (R1584, #3031), where one of the methods the prelude lacks may apply.
# Lifted by: #2044
println(1)
println(Base.tail((a = 1, b = 2.0)))
