# `isdefined`, `isdefinedglobal` and `isconst` ask at the frame's world (#3812). A constant that
# `Core.declare_const` makes in the statement has no partition in the statement's world; rc2 backdates it:
# it is defined there, but not constant until the world moves on (`Core.@latestworld`).
module A; const x = 1; end
begin
    Core.declare_const(A, :y, 3)
    Core.declare_const(A, :x, 2)
    Core.declare_const(Main, :c, 4)
    println((isdefined(A, :y), isdefinedglobal(A, :y), isconst(A, :y), isconst(A, :x)))
    println((isdefined(Main, :c), isdefinedglobal(Main, :c), isconst(Main, :c)))
    Core.@latestworld
    println((isdefined(A, :y), isdefinedglobal(A, :y), isconst(A, :y), isconst(A, :x)))
    println((isdefined(Main, :c), isdefinedglobal(Main, :c), isconst(Main, :c)))
end
