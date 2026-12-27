# `using` of a package (#2354, layer 2): Verne loads no package yet (`require`), so the path's first name,
# when it is none of Core, Base and Main, is refused.
# Lifted by: #2355
println(1)
using Random
