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
