# Compare an imported binding with a copy of its value.
@assert VERSION == v"1.14.0-rc2"
module Client
module A
export x
x = 1
end
module B
import ..A: x
export x
import Base: +
export +
end
f(x) = x + 1
before = f(3)
using .A,.B
A.x = 32
@assert (before,f(3),x,B.x) == (4,4,32,32)
println("One source through two exporters: ", (before,f(3),x,B.x))
end

module Types
const T = Float64
function rebound()
    T = Int
    local y::T = 1
    first = typeof(y)
    T = Bool
    y = 1
    (first,typeof(y))
end
function hidden()
    T = Int
    local y::T
    let T = Bool
        y = 1
    end
    typeof(y)
end
fixed = let T = Int
    f(x) = 2
    f(x::T) = 1
    T = Bool
    (f(1),f(true))
end
@assert rebound() == (Int,Bool) && hidden() == Int && fixed == (1,2)
println("Types on writes ", rebound(), ", shadowed ", hidden(), ", signature ", fixed)
end

# A new binding can inherit a value of the wrong type. Inspect the
# runtime value via eval, without using it as the declared type.
let m = Module(:Life)
    Core.eval(m, :(x = 1))
    Base.delete_binding(m,:x)
    Core.eval(m, :(global x::String))
    pair = (Core.eval(m, :(Core.get_binding_type(@__MODULE__, :x))),Core.eval(m,:x))
    @assert pair == (String,1)
    println("Deleted and redeclared: ", pair)
end

# At top level the entry view, the last explicit refresh and an
# invokelatest view can all be different.
module Handler
f(::Any) = 1
try
    @eval f(::Number) = 2
    Core.eval(@__MODULE__, :(f(::Int) = 3))
    @assert (f(1), Base.invokelatest(f,1)) == (2,3)
    println("Before throw: ", (f(1), Base.invokelatest(f,1)))
    Base.invokelatest(error,"stop")
catch err
    err isa ErrorException && err.msg == "stop" || rethrow()
    @assert (f(1),Base.invokelatest(f,1)) == (1,3)
    println("In handler: ", (f(1),Base.invokelatest(f,1)))
end
@assert f(1) == 3
end

# Compare one outer request with a nested include. The first
# macro writes a constant but returns an empty top-level expression.
let code = """
const K = 1
macro change()
    Core.eval(__module__, :(const K = 2))
    Expr(:toplevel)
end
macro pick()
    K
end
@change
@pick
"""
    a = Base.include_string(Module(),code)
    b = Base.include_string(Module(),replace(code,"@change\n@pick"=>"Base.include_string(@__MODULE__, \"@change\\n@pick\")"))
    @assert (a,b) == (2,2)
    println("Empty splice, direct and nested: ",(a,b))
end

# Defining a wrapper itself costs a world. Calling it twice does not.
let m = Module(:Tool)
    w = Base.get_world_counter()
    f = Core.eval(m, :((pointer,) -> ccall(:jl_get_world_counter, UInt, ())))
    w1 = Base.get_world_counter()
    x = Base.invokelatest(f,nothing)
    y = Base.invokelatest(f,nothing)
    @assert w1 > w && w1 == x == y
    println("World increments for definition then calls: ", Int.((w1-w,x-w1,y-x)))
end

# Keep expansion of the two observations inside the same outer request.
# In the second version, wrap them in a block so both expand before either runs.
let setup = """
const K = 1
macro stamp()
    K
end
const seen = Any[]
macro change()
    Core.eval(__module__, :(const K = 2))
    p = :(push!(seen, (@stamp(), K)))
    esc(Expr(:toplevel, Expr(:toplevel, Expr(:toplevel), p), p))
end
@change
seen
"""
    x = Base.include_string(Module(),setup)
    y = Base.include_string(Module(),replace(setup,":toplevel, Expr(:toplevel, Expr(:toplevel), p), p"=>":block, p, p"))
    @assert x == [(1,2),(2,2)] && y == [(1,2),(1,2)]
    println("Two yields or one block: ",x," vs ",y)
end
