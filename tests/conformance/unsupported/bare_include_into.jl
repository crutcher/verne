# `Base.IncludeInto(m)` of a `baremodule`, which binds no `include`: rc1 shows it as a struct,
# `Base.IncludeInto(Main.B)`, where Verne's `print` would write `Main.B.include`, so it is refused (R1520).
# Lifted by: #3116
baremodule B
end
println(1)
println(repr(Base.IncludeInto(B)))
