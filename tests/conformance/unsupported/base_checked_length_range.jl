# `Base.checked_length` of a range (#3031): rc2 runs range.jl's `checked_length(r::AbstractUnitRange)`, which
# throws `OverflowError` where the length overflows; the prelude holds only checked.jl's
# `checked_length(r) = length(r)`, which would not. Refused (R1584), never the held method's answer. Of an
# argument no range method takes, the held method runs.
# Lifted by: #2044
println(Base.checked_length((1, 2, 3)))
println(Base.checked_length(1:4))
