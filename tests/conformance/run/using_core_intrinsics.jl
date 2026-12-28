# `using Core.Intrinsics` (#3183; Base's own `using` of it, and InteractiveUtils'): Core's submodule
# `Intrinsics`, a module Verne makes with Base's submodules, under Core. Its names are the values Base and
# Core give them, so an intrinsic read through it is the one Verne runs.
println(1)
using Core.Intrinsics
println(add_int(1, 2))
println(Core.Intrinsics, " ", parentmodule(Core.Intrinsics), " ", fullname(Core.Intrinsics))
println(Core.Intrinsics.add_int === Core.add_int, " ", Intrinsics.add_int === Base.add_int)
module S
using Core.Intrinsics: sub_int
f() = sub_int(5, 3)
end
println(S.f())
