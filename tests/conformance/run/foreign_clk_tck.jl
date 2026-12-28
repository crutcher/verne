# `Sys.SC_CLK_TCK`'s foreign call (sysinfo.jl:173): the reference binding answers 100 (#2479), here by
# `@ccall`, in Base's own spelling, `Clong` (`c.jl:104`, `Int` off Windows).
println(1)
println(@ccall(jl_SC_CLK_TCK()::Clong))
