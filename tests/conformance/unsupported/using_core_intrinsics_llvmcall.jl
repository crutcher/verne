# `Core.Intrinsics` is a module Verne makes (#3183), but `llvmcall` (Random's XoshiroSimd imports it) is an
# intrinsic Verne holds no value for, so reading it is refused, not called undefined.
# Lifted by: #3152
println(1)
println(Core.Intrinsics.llvmcall)
