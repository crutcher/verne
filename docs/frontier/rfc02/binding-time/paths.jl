# Two consumers import the same two providers. Only one has a value yet.
@assert VERSION == v"1.14.0-rc2"
function witness(depth,pre,reverse_order)
    root = Module()
    Core.eval(root, :(module A; export x; end))
    Core.eval(root, :(module B; export x; const x = 2; end))
    p = :A
    for i in 1:depth
        link = Symbol(:Link,i)
        Core.eval(root, :(module $link; using ..$p; export x; end))
        p=link
    end
    for name in (:Left,:Right)
        Core.eval(root, :(module $name; using ..$p; end))
        Core.eval(Base.invokelatest(getglobal, root, name), :(using ..B))
    end
    a,b = [Base.invokelatest(getglobal,root,s) for s in (:Left,:Right)]
    pre !== :none && @assert Base.invokelatest(isdefined, pre === :left ? a : b, :x)
    w = Base.get_world_counter()
    Core.eval(Base.invokelatest(getglobal,root,:A), :(const x = 1))
    see(world,m) = Base.invoke_in_world(world,isdefined,m,:x) ? Base.invoke_in_world(world,getglobal,m,:x) : nothing
    pair(world) = reverse_order ? reverse((see(world,b),see(world,a))) : (see(world,a),see(world,b))
    old = pair(w)
    now = pair(Base.get_world_counter())
    old2 = pair(w)
    (old,now,old2)
end

# Test both orders of inspection. An intervening latest-world read
# must leave the two saved-world answers unchanged in these trials.
for depth=0:2, pre in (:none,:left,:right), rev in (false,true)
    old,now,again = witness(depth,pre,rev)
    expected = depth == 0 ? (pre === :left ? 2 : nothing, pre === :right ? 2 : nothing) : (2,2)
    @assert old == expected && old == again && now == (nothing,nothing)
    rev || println("Links ",depth,", earlier isdefined on ",pre,", old bindings ",old)
end
