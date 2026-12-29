# `using` inside a top-level `if` (#3255), as the jll packages load a dependency under a platform test
# (`if !Sys.isapple(); using CompilerSupportLibraries_jll; end`). rc1's lowering calls JuliaLowering's
# `eval_using` there; Verne's calls `Core._eval_using`, which eval refuses (R4121).
# Lifted by: #3255
println(1)
if 1 < 2
    using Base.Iterators: take
end
println(2)
