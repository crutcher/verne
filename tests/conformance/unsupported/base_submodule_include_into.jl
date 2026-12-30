# `Base.IncludeInto(m)` of one of Base's submodules: rc1 shows `Base.IncludeInto(Base.Iterators)` as a
# struct, since `Iterators` is a `baremodule` with no `include`, and `Base.IncludeInto(Base.Ryu)` as
# `Base.Ryu.include`. Verne doesn't record which submodules bind `include`, so each is refused (R1520,
# #3220), where it printed `Base.Iterators.include`.
# Lifted by: #3220
println(1)
println(repr(Base.IncludeInto(Base.Iterators)))
