# Base.Sys's own functions (#3152): rc1's `base/osinfo.jl` run in `Base.Sys` by the small prelude. `KERNEL`
# is the reference platform's foreign binding's answer to `ccall(:jl_get_UNAME, Any, ())`, `:Linux`; each
# predicate's method of no arguments is rc1's `@eval` expansion on the reference platform. `ARCH` is
# `sysinfo.jl`'s, `ccall(:jl_get_ARCH, Any, ())`, `:x86_64`.
println(Sys.KERNEL)
println(Sys.ARCH)
println(Sys.isunix(), " ", Sys.islinux(), " ", Sys.isbsd(), " ", Sys.isapple(), " ", Sys.iswindows())
println(Sys.isfreebsd(), " ", Sys.isopenbsd(), " ", Sys.isnetbsd(), " ", Sys.isdragonfly(), " ", Sys.isjsvm())
println(Sys.iswindows(:NT), " ", Sys.isapple(:Darwin), " ", Sys.isbsd(:FreeBSD), " ", Sys.isunix(:Emscripten))
if Sys.iswindows() || Sys.isapple()
    println("not here")
else
    println("Linux, as the reference platform")
end
