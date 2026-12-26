# No index is passed. The singleton is the only successful bounds check.
t001() = isassigned(Int[])
t002() = isassigned([9])
t003() = isassigned([2, 3])
t004() = isassigned(Vector{Int}(undef, 1))
