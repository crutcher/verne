# `Core.declare_const(M, :x)` (#3888), with no value, on a name that is bound already: a constant keeps its
# value, and the world doesn't advance; a global or an import is an error.
const a = 6
function f end
struct S end
module M
    const c = 2
    g = 3
    function h end
    import Base: sin
    using Base: cos
end
w = Base.get_world_counter()
println(Core.declare_const(Main, :a), " ", a)
println("unchanged: ", Base.get_world_counter() == w)
println(Core.declare_const(Main, :f))
println(Core.declare_const(Main, :S))
println(Core.declare_const(Main, :M))
println(Core.declare_const(M, :c), " ", M.c)
println(Core.declare_const(M, :h))
x = 1
y::Int = 2
function declare(m, n)
    try
        Core.declare_const(m, n)
    catch e
        println(e.msg)
    end
end
declare(Main, :x)
declare(Main, :y)
declare(M, :g)
declare(M, :sin)
declare(M, :cos)
println(x, " ", y, " ", M.g)
