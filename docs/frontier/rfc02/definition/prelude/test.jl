# Compares the prelude with rc1's own C code: `julia -O1 --startup-file=no prelude/test.jl`
include("Prelude.jl")
@eval Prelude note(t, i, x) = nothing      # only the definition has this one
const it = Base.iterate
lists = Any[(1:3,), ([1, "a", nothing],), ((1, 2), 3:4, Core.svec(5, 6)), ("héllo",), (Dict(1 => 2),), ((a = 1, b = "x"),), (Memory{Any}(undef, 0), 1:0), (Iterators.filter(isodd, 1:9), (), [2.5])]
atomic = AtomicMemory{Int}(undef, 1)
Core.memoryrefset!(Core.memoryrefnew(atomic), 9, :monotonic, true)
push!(lists, (atomic,), (fill(3),), (reshape(sizehint!([1, 2, 3, 4], 32), 2, 2),), (deleteat!([1, 2, 3], 1),))
n = 0
for f in (tuple, vcat, (x...) -> length(x)), args in lists
    a = Core._apply_iterate(it, f, args...); b = Prelude.splat(it, f, args...)
    isequal(a, b) && typeof(a) === typeof(b) || error("splat: ", f, " ", args, " gives ", b, ", not ", a)
    global n += 1
end
mutable struct Box; @atomic a::Int; b::Any; end
for (op, v) in ((+, 3), (-, 5), (max, 100))
    x = Box(7, "s"); y = Box(7, "s")
    a = modifyfield!(x, :a, op, v, :sequentially_consistent); b = Prelude.modify_field(y, :a, op, v, :sequentially_consistent)
    (a[1], a[2], x.a) === (b[1], b[2], y.a) || error("modify_field: ", (a, x.a), (b, y.a))
    m = Memory{Int}(undef, 2); m .= 7; k = copy(m)
    a = Core.memoryrefmodify!(memoryref(m, 2), op, v, :not_atomic, true); b = Prelude.modify_memory(memoryref(k, 2), op, v, :not_atomic, true)
    (a[1], a[2], m[2]) === (b[1], b[2], k[2]) || error("modify_memory")
    global n += 2
end
for order in (:monotonic, :acquire, :release, :acquire_release, :sequentially_consistent)
    x = Box(7, "s"); y = Box(7, "s")
    a = modifyfield!(x, :a, +, 3, order); b = Prelude.modify_field(y, :a, +, 3, order)
    (a[1], a[2], x.a) === (b[1], b[2], y.a) || error("modify_field with ", order)
    global n += 1
end
bad(args...) = try; Core._apply_iterate(it, tuple, args...); catch e; typeof(e); end
bad2(args...) = try; Prelude.splat(it, tuple, args...); catch e; typeof(e); end
for a in ((nothing,), (:x,), (sin,)); bad(a...) === bad2(a...) || error("errors differ: ", a, bad(a...), bad2(a...)); global n += 1; end
# finalizers: the same order as rc1's own
mutable struct Thing; n; end
heard = Any[]; ours = Any[]
let a = Thing(1), b = Thing(2), a2 = Thing(1), b2 = Thing(2)
    for i in 1:3; finalizer(x -> push!(heard, (i, x.n)), a); finalizer(x -> push!(heard, (i, x.n)), b); end
    for i in 1:3; Prelude.add_finalizer(x -> push!(ours, (i, x.n)), a2); Prelude.add_finalizer(x -> push!(ours, (i, x.n)), b2); end
    finalize(b); Prelude.finalize_object(b2); finalize(b); Prelude.finalize_object(b2); finalize(a); Prelude.finalize_object(a2)
end
isequal(heard, ours) && length(ours) == 6 || error("finalizers: ", heard, " ", ours)
n += 1
# the pairs that a modify gives have the place's type
let x = Box(7, "s"); Prelude.modify_field(x, :a, +, 1, :sequentially_consistent) isa Pair{Int, Int} && Prelude.modify_field(x, :b, (a, b) -> b, 1, :not_atomic) isa Pair{Any, Any} || error("pairs"); global n += 1; end
# one that puts itself back runs once
let a = Thing(1), times = Ref(0)
    again(x) = (times[] += 1; Prelude.add_finalizer(again, x))
    Prelude.add_finalizer(again, a); Prelude.finalize_object(a); Prelude.finalize_object(a)
    times[] == 2 || error("a finalizer that puts itself back ran ", times[], " times"); global n += 1
end
let w = Prelude.add_weak(WeakRef(Thing(3))); Prelude.on_event(Prelude.ENTRIES.count); w.value === nothing || error("weak"); global n += 1; end
# the table inside an IdDict: the same table, place by place, as rc1's C code, for random puts, gets and pops
same_table(a, b) = length(a) == length(b) && all(i -> isassigned(a, i) == isassigned(b, i) && (!isassigned(a, i) || a[i] === b[i]), eachindex(a))
using Random
for seed in 1:20
    rng = Xoshiro(seed)
    a = Memory{Any}(undef, 32); b = Memory{Any}(undef, 32)
    keys = Any[nothing, :a, "b", 1:300..., (Ref(i) for i in 1:50)..., Int, 2.5]
    for step in 1:600
        k = rand(rng, keys); v = rand(rng, 1:9)
        global n += 1
        if rand(rng) < 0.6
            x = Ref{Cint}(7); y = Ref{Cint}(7)
            a = ccall(:jl_eqtable_put, Memory{Any}, (Any, Any, Any, Ptr{Cint}), a, k, v, x)
            b = GC.@preserve y Prelude.eqtable_put(b, k, v, Base.unsafe_convert(Ptr{Cint}, y))
            x[] == y[] || error("put says ", x[], " ", y[])
        elseif rand(rng) < 0.5
            x = Ref{Cint}(7); y = Ref{Cint}(7)
            p = ccall(:jl_eqtable_pop, Any, (Any, Any, Any, Ptr{Cint}), a, k, :none, x)
            q = GC.@preserve y Prelude.eqtable_pop(b, k, :none, Base.unsafe_convert(Ptr{Cint}, y))
            p === q && x[] == y[] || error("pop")
        else
            ccall(:jl_eqtable_get, Any, (Any, Any, Any), a, k, :none) === Prelude.eqtable_get(b, k, :none) || error("get")
            i = UInt(rand(rng, 0:length(a)))
            ccall(:jl_eqtable_nextind, Csize_t, (Any, Csize_t), a, i) == Prelude.eqtable_next(b, i) || error("next ", i)
        end
        same_table(a, b) || error("tables differ after ", step, " steps of ", seed)
    end
end
# identity sets: the same list, place by place, and the same places given out
P(x) = Base.unsafe_convert(Ptr{eltype(x)}, x)
for seed in 1:20
    rng = Xoshiro(seed)
    a = b = nothing
    a = Memory{Any}(undef, 4); b = Memory{Any}(undef, 4); places = Memory{UInt8}(undef, 0); last = 0
    keys = Any[nothing, :a, "b", 1:60..., (Ref(i) for i in 1:20)..., Int, 2.5]
    for step in 1:400
        k = rand(rng, keys)
        global n += 1
        i = ccall(:jl_idset_peek_bp, Int, (Any, Any, Any), a, places, k)
        i == Prelude.idset_find(b, nothing, k) || error("find")
        if i == -1 && rand(rng) < 0.7
            m1 = Ref{Csize_t}(last); m2 = Ref{Csize_t}(last); i1 = Ref(0); i2 = Ref(0)
            a = ccall(:jl_idset_put_key, Any, (Any, Any, Ptr{Csize_t}, Ptr{Int}), a, k, m1, i1)
            b = GC.@preserve m2 i2 Prelude.idset_add(b, k, P(m2), P(i2))
            (m1[], i1[]) == (m2[], i2[]) || error("add gives ", (m1[], i1[]), " ", (m2[], i2[]))
            places = ccall(:jl_idset_put_idx, Any, (Any, Any, Int), a, places, i1[])
            last = Int(m1[])
        elseif i != -1 && rand(rng) < 0.6
            ccall(:jl_idset_pop, Int, (Any, Any, Any), a, places, k) == Prelude.idset_remove(b, nothing, k) || error("remove")
            while last > 0 && !isassigned(a, last); last -= 1; end
        end
        same_table(a, b) || error("lists differ after ", step, " steps of ", seed)
    end
end
for x in (:(a + b * f(1, :c)), quote let y = 2; y end end)
    y = Prelude.copy_ast(x); x == y && x !== y || error("copy_ast"); global n += 1
end
for x in (:(@__MODULE__), :(Base.Cartesian.@nref 3 A i), :(Base.Cartesian.@nexprs 4 i -> y[i] = A[i+j]))
    Prelude.expand_macro(x, Main, 1, 0, 1) == macroexpand(Main, x) || error("macro expansion")
    global n += 1
end
println(n, " comparisons, all equal")
