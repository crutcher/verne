# In a throwaway module, use the same local top-module setting as Compiler.
# Give a container both a physical and a logical size to distinguish the calls.
struct BufferView
    size::Tuple{Int}
    used::Int
end
Base.getproperty(v::BufferView, s::Symbol) = s === :size ? (v.used,) : getfield(v, s)

function target(code)
    calls = (x for x in only(code.args).code if Meta.isexpr(x, :call))
    return only(x.args[1].mod for x in calls if x.args[1] isa GlobalRef &&
                x.args[1].name === :getproperty)
end

function check_top()
    m = Module(:LocalTop, false, false)
    Core.eval(m, :(const getfield = $(Core.getfield)))
    Core.eval(m, :(const getproperty = $(Core.getfield)))
    Core.eval(m, :(const _included_files = $(BufferView((11,), 7))))
    # Right side of Base_compiler.jl:17.
    tree = :(getfield(_included_files.size, 1))
    world = Base.get_world_counter()
    lower() = Base.fl_lower(m, deepcopy(tree), world, true, LineNumberNode(17, :probe))[1]
    before = lower()
    w = Base.get_world_counter()
    ccall(:jl_set_istopmod, Cvoid, (Any, Bool), m, false)
    @assert Base.get_world_counter() == w == world
    after = lower()
    @assert Base.get_world_counter() == world
    @assert target(before) === Base && target(after) === m

    # Execute both after the change. Each already names its own callee.
    a, b = Core.eval(m, before), Core.eval(m, after)
    @assert a == 7 && b == 11
    println("Julia ", VERSION, "  same world  ", target(before), " → ", a,
            "  ", target(after), " → ", b)
end

check_top()
