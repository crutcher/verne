# `using Core.IR` (#3183; Serialization's first `using`): Core's submodule `IR`, as rc1's `boot.jl` makes it,
# is a module Verne makes with Base's submodules, under Core. It is reached by `using`, `import` and
# `Core.IR`, and names itself and its parent as rc1's does.
using Core.IR
println(Core.IR, " ", IR)
println(parentmodule(IR), " ", nameof(IR), " ", fullname(IR))
module S
import Core.IR
f() = IR
end
module T
using Core: IR
g() = IR
end
println(S.f() === Core.IR, " ", T.g() === Core.IR)
