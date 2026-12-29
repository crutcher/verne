# `Core.declare_const(M, :x, v)` (#2877): `v`, the constant bound in `M`, the world advanced where `const`
# advances it (#2876; worlds are kept up to a strictly increasing renaming, so only the relations print),
# with rc2's errors. Its `TypeError`s, which a `catch` can't see yet (R1563), are eval's unit tests'. The
# machine runs it as a declaration; a top-level statement starts in the newest world, so the next one
# reads the constant.
println(Core.declare_const isa Core.Builtin)
println(Core.declare_const)
println(Core.declare_const(Main, :a, 1))
println(a, " ", isconst(Main, :a))
w = Base.get_world_counter()
Core.declare_const(Main, :a, 2.0)
println(a, " advanced: ", Base.get_world_counter() > w)
w = Base.get_world_counter()
Core.declare_const(Main, :a, 2.0)
println("same value, unchanged: ", Base.get_world_counter() == w)
module M end
Core.declare_const(M, :b, 7)
println(M.b)
x = 1
try
    Core.declare_const(Main, :x, 2)
catch e
    println(e)
end
try
    Core.declare_const(Main)
catch e
    println(e)
end
try
    Core.declare_const(Main, :y, 1, 2)
catch e
    println(e)
end
