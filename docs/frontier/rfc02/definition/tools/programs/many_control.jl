# Small programs about control: closures, exceptions, tasks, finalizers, worlds, memory, code as data.
S(x) = Symbol(x)
mutable struct Box_; v::Any; end
mutable struct At; @atomic n::Int; end
counter() = (n = 0; () -> (n += 1))
fib(n) = n < 2 ? n : fib(n - 1) + fib(n - 2)
kw(a; b = 2, c...) = (a, b, length(c))
va(a, bs...) = (a, bs)
opt(a, b = a + 1) = a * b
t001() = fib(10)
t002() = (c = counter(); c(); c(); c())
t003() = kw(1), kw(1; b = 5), kw(1; z = 3, b = 4)
t004() = va(1), va(1, 2, 3)
t005() = opt(3), opt(3, 5)
t006() = kw(1, 2)
t007() = (l = Any[]; push!(l, 1); try; push!(l, 2); error("x"); catch; push!(l, 3); finally; push!(l, 4); end; Tuple(l))
t008() = try; throw(1); catch e; e + 1; end
t009() = try; [1][2]; catch e; e isa BoundsError; end
t010() = try; error("abc"); catch e; S(e.msg); end
t011() = (l = Any[]; try; try; error("a"); finally; push!(l, 1); end; catch; push!(l, 2); end; Tuple(l))
t012() = try; try; error("a"); catch; error("b"); end; catch e; (S(e.msg), length(current_exceptions())); end
t013() = try; try; error("a"); catch; rethrow(); end; catch e; S(e.msg); end
t014() = (l = Any[]; f() = try; return 1; finally; push!(l, 2); end; (f(), Tuple(l)))
t015() = (l = Any[]; r = 0; for i in 1:5; try; i == 3 && continue; i == 5 && break; r += i; finally; push!(l, i); end; end; (r, Tuple(l)))
t016() = error("a", 1)
t017() = throw(ArgumentError("x"))
t018() = (@assert 1 == 2)
t019() = sin("x")
t020() = nosuch(1)
t021() = try; sin("x"); catch e; (e isa MethodError, e.f === sin, length(e.args)); end
t022() = S(sprint(showerror, ErrorException("oh")))
t023() = S(sprint(showerror, DivideError()))
t024() = S(sprint(showerror, BoundsError([1, 2], 3)))
t025() = (s = 0; for i in 1:3, j in 1:3; j > i && break; s += i * j; end; s)
t026() = (i = 0; while true; i += 1; i > 4 && break; end; i)
t027() = (x = 5; x > 3 ? :big : :small), (true && false), (false || true)
t028() = let x = 1; x += 1; x; end
t029() = [f(3) for f in (x -> x + 1, x -> x * 2)] == [4, 6]
t030() = (add(x) = y -> x + y; add(2)(3))
t031() = map(x -> x isa Int ? 1 : 2, Any[1, "a"]) == [1, 2]
t032() = (∘(x -> x + 1, x -> 2x))(5), (5 |> x -> x - 1)
t033() = (l = Any[]; g() = (push!(l, 1), push!(l, 2)); g(); Tuple(l))
t034() = (t = @task 1 + 1; schedule(t); (fetch(t), istaskdone(t), istaskfailed(t)))
t035() = (l = Any[]; t = @async((push!(l, 1); yield(); push!(l, 3))); yield(); push!(l, 2); wait(t); Tuple(l))
t036() = (t = @async(error("x")); try; wait(t); catch e; (e isa TaskFailedException, istaskfailed(t)); end)
t037() = (c = Channel{Int}(1); @async((put!(c, 1); put!(c, 2); close(c))); sum(c))
t038() = (c = Channel(ch -> foreach(i -> put!(ch, i), 1:3)); collect(c) == [1, 2, 3])
t039() = (l = Any[]; x = Box_(1); finalizer(b -> push!(l, b.v), x); finalize(x); finalize(x); Tuple(l))
t040() = (l = Any[]; x = Box_(1); finalizer(b -> push!(l, 1), x); finalizer(b -> push!(l, 2), x); finalize(x); Tuple(l))
t041() = (a = At(1); r = @atomic(a.n += 2); q = @atomicswap(a.n = 7); u = @atomicreplace(a.n, 7 => 8); (r, q, u, @atomic(a.n)))
t042() = (a = At(1); a.n = 3)
t043() = (l = ReentrantLock(); lock(l); r = islocked(l); unlock(l); (r, islocked(l)))
t044() = (@eval q44() = 1; Base.invokelatest(q44))
t045() = (@eval q45() = 1; @eval q45() = 2; Base.invokelatest(q45))
t046() = eval(:(1 + 2)), eval(:x46_ => 1)
t047() = Meta.parse("1 + 2") == :(1 + 2)
t048() = :(a + b).head, length(:(f(x, y)).args)
t049() = (x = 3; Expr(:call, :+, 1, x) == :(1 + $x))
t050() = gensym() == gensym()
t051() = (r = Ref(1); r[] += 1; r[])
t052() = (r = Ref(5); p = Base.unsafe_convert(Ptr{Int}, r); GC.@preserve r unsafe_load(p))
t053() = (a = [1, 2, 3]; GC.@preserve a (unsafe_store!(pointer(a), 9, 2); a[2]))
t054() = (a = [1, 2]; p = pointer(a); GC.@preserve a unsafe_load(Ptr{UInt8}(p) + 8))
t055() = reinterpret(UInt8, [0x0102])[1], reinterpret(Int32, 1.0f0)
t056() = unsafe_string(pointer("abc"), 2) == "ab"
t057() = isbits(1), isbits("a"), isbitstype(Tuple{Int, Int}), sizeof(Tuple{Int8, Int})
t058() = objectid(:a) == objectid(:a), objectid(Box_(1)) == objectid(Box_(1))
t059() = (d = IdDict(); d[:a] = 1; d["x"] = 2; (d[:a], length(d), get(d, "y", 0)))
t060() = (w = WeakRef(Box_(3)); w.value isa Union{Box_, Nothing})
t061() = Base.return_types(+, (Int, Int))[1]
t062() = hasmethod(sin, (Float64,)), hasmethod(sin, (String,)), length(methods(kw))
t063() = applicable(+, 1, 2), applicable(sin, "a")
t064() = invoke(+, Tuple{Number, Number}, 1, 2)
t065() = begin r = @isdefined(x65); x65 = 1; (r, @isdefined(x65)) end
t066() = begin x = 1; r = try; x::String; catch e; e isa TypeError; end; (x::Int, r) end
t067() = (f(x::Int) = 1; f(x) = 2; (f(1), f("a")))
t068() = (y::Int = 2.0; y)
t069() = (y::Int = 2.5; y)
function t070(); local z70; z70; end
t071() = (function r(n); n == 0 && return :done; r(n - 1); end; r(20))
t072() = tuple(1:3...), +(1, (2, 3)...), max([4, 9, 2]...)
t073() = Tuple(x for x in 1:4 if x != 2)
t074() = begin a, b = 1, 2; a, b = b, a; c, d... = (1, 2, 3); (a, b, c, d) end
t075() = begin (; p, q) = (q = 1, p = 2); (p, q) end
t076() = @something(nothing, 4), @coalesce(missing, 5)
t077() = (o = 0; foreach(x -> o += x, 1:3); o)
t078() = (s = 0; @inbounds for i in 1:3; s += (10, 20, 30)[i]; end; s)
t079() = Iterators.take(1:10, 3) |> collect == [1, 2, 3], collect(Iterators.filter(isodd, 1:5)) == [1, 3, 5]
t080() = first(Iterators.drop(1:10, 3)), collect(Iterators.product(1:2, 1:2))[4]
t081() = collect(Iterators.flatten([[1], [2, 3]])) == [1, 2, 3], collect(Iterators.reverse(1:3)) == [3, 2, 1]
t082() = (it = Iterators.Stateful([1, 2]); (popfirst!(it), isempty(it), popfirst!(it), isempty(it)))
t083() = Base.Broadcast.broadcast(+, (1, 2), 3), (1, 2) .* 2
t084() = (a = zeros(Int, 2); a .= [3, 4]; a .+= 1; a == [4, 5])
t085() = Core.sizeof(Box_(1)), nfields(P85(1)), getfield(P85(1), 1)
struct P85; x::Int; end
t086() = ifelse(true, 1, 2), identity(3), (x -> x)(4)
t087() = Base.Threads.threadid(), Base.Threads.nthreads()
t088() = (v = Threads.Atomic{Int}(1); Threads.atomic_add!(v, 2); v[])
t089() = task_local_storage(() -> task_local_storage(:k), :k, 5)
t090() = (sv = Base.ScopedValues.ScopedValue(1); (sv[], Base.ScopedValues.with(() -> sv[], sv => 2), sv[]))

# A swap stores before reporting an undefined old reference. Neither
# exception may undo a store or lose the value that preceded the throw.
mutable struct AtomicSlot
    @atomic x::Any
    AtomicSlot() = new()
end
function t091()
    slot = AtomicSlot()
    old = :untouched
    failed = try
        old = @atomicswap slot.x = :first
        false
    catch e
        e isa UndefRefError
    end
    try
        throw(@atomicswap slot.x = :second)
    catch previous
        (failed, old, previous, @atomic(slot.x))
    end
end
