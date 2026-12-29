# Each module's own `include` (#2355): 1.14's `Base.IncludeInto(m)`, a constant that every module but a
# `baremodule` binds, as `jl_add_standard_imports` does. It prints as its module's `include`.
println(1)
f = include
println(f === include)
println(include)
println(typeof(include), " ", include isa Function, " ", include === Base.IncludeInto(Main))
println(isconst(Main, :include), " ", isdefined(Main, :include), " ", include.m)
println((include, 2), " ", string(include), " ", repr(include))
module M
println(include, " ", include === Main.include, " ", include.m)
println(isconst(M, :include), " ", typeof(include))
end
println(M.include, " ", M.include === Base.IncludeInto(M))
baremodule B
end
println(isdefined(B, :include))
# rc1 shows an `IncludeInto` that isn't its module's own `include` as a struct (`show.jl:3557`): Base's
# `include` is a function, and Core binds none (`test/show.jl:3599`).
println(repr(Base.IncludeInto(Base)), " ", Base.IncludeInto(Core), " ", (Base.IncludeInto(Base), 1))
println(string(Base.IncludeInto(Core)), " ", Base.IncludeInto(Main), " ", repr(Base.IncludeInto(M)))
