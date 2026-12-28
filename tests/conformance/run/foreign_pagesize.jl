# `Sys.PAGESIZE`'s foreign call (sysinfo.jl:176): the reference binding answers 4096 (#2479), in Base's own
# spelling, `Clong` (`c.jl:104`, `Int` off Windows).
println(1)
println(Int(ccall(:jl_getpagesize, Clong, ())))
