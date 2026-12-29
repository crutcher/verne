# A program's method of `Base.tail` beside rc2's `tail(::NamedTuple)` (namedtuple.jl), which the prelude
# lacks (#3031): Verne's dispatch would run the program's `tail(x)` where rc2 runs namedtuple.jl's, so the
# call is refused (R1584). The calls before it reach no method the prelude lacks, and run.
# Lifted by: #2044
import Base: tail
tail(x) = :mine
println(tail((1, 2, 3)))
println(tail(:a))
println(Base.tail((a = 1, b = 2)))
