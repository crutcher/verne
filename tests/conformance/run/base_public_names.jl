# The names Base makes public without exporting them (#3302): Base's own binding is named by its path,
# `typeof(Base.tail)`, as rc2 prints it, and Main doesn't see the bare name (unsupported/base_public_bare.jl).
println(typeof(Base.tail))
println(Base.tail((1, 2, 3)))
println(Base.tail)
println(repr(Base.tail))
println((Base.tail, 1))
println(Base.Checked)
println(typeof(isnothing))
