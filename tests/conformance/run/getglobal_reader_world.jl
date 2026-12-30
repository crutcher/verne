# `getglobal` and a qualified read (`M.x`, Base's `getproperty` over `getglobal`) read at the frame's world
# (#3812), as a plain read does (#2877): `Core.declare_const` emits no `latestworld`, so each read before
# `Core.@latestworld` runs in the older world, where `A.x` and `Main.m` are still 1, and through an import
# (`import ..A.x`, `using ..A`) their target is read in that world too.
module A; export x; const x = 1; end
module B; import ..A.x; end
module C; using ..A; end
const m = 1
begin
    Core.declare_const(A, :x, 2)
    Core.declare_const(Main, :m, 2)
    println((getglobal(A, :x), A.x, getglobal(Main, :m), Main.m))
    println((getglobal(B, :x), B.x, getglobal(C, :x), C.x))
    Core.@latestworld
    println((getglobal(A, :x), A.x, getglobal(Main, :m), Main.m))
    println((getglobal(B, :x), B.x, getglobal(C, :x), C.x))
end
