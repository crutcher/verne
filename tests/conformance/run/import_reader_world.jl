# A read through an import reads its target at the reader's world (#2877): an explicit import (`import
# ..A.x`), `using ..A: x`, and a name `using ..A` resolves alike. `Core.declare_const` emits no
# `latestworld`, so each call before `Core.@latestworld` runs in the older world, where `A.x` is still 1,
# and each after it sees 2.
module A; export x; const x = 1; g() = x; end
module B; import ..A.x; f() = x; end
module C; using ..A: x; h() = x; end
module D; using ..A; k() = x; end
begin
    Core.declare_const(A, :x, 2)
    println((A.g(), B.f(), C.h(), D.k()))
    Core.@latestworld
    println((A.g(), B.f(), C.h(), D.k()))
end
