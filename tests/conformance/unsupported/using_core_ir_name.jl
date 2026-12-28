# `using Core.IR` runs (#3183), but `CodeInfo`, which `Core.IR` exports, is a value Verne doesn't hold yet:
# reading it through the `using` is refused, not called undefined.
# Lifted by: #3152
using Core.IR
println(1)
println(CodeInfo)
