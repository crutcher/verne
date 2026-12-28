# `using` of one of Core's submodules (#2845 made Base's): Verne holds no `Core.Intrinsics` module, so the
# path is refused.
# Lifted by: #3183
println(1)
using Core.Intrinsics
println(add_int(1, 2))
