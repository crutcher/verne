# Base's own `@inbounds`, tried with programs that write no `@inbounds` themselves.
#
#   julia --startup-file=no --check-bounds=yes bounds.jl N     program N, with every check
#   julia --startup-file=no bounds.jl N                        program N, as a program runs
#   julia --startup-file=no bounds.jl                          the names, a line each
#
# Where the first throws a BoundsError and the second doesn't, an `@inbounds` of Base claimed what isn't so.
# Every program shrinks an array while Base works on it, or behind a view of it. One program for each start, since a
# write outside an array can break what comes after it.
const N = 1000
fresh() = collect(1:N)
shrink!(v, n = 1) = (resize!(v, n); sizehint!(v, n); nothing)
"The function that shrinks `v` at its tenth call, and otherwise gives `g` of its arguments."
function shrinking(v, g)
    calls = Ref(0)
    (x...) -> (calls[] += 1; calls[] == 10 && shrink!(v); g(x...))
end
outcome(f) = try f(); "returned" catch e; string(typeof(e)) end
const ONLY = isempty(ARGS) ? 0 : parse(Int, ARGS[1])
const NUMBER = Ref(0)
function say(name, f)
    NUMBER[] += 1
    ONLY == 0 && println(name)
    ONLY == NUMBER[] && println(outcome(f))
end

for (name, g, call) in (
        ("map", identity, (f, v) -> map(f, v)),
        ("map!", identity, (f, v) -> map!(f, zeros(Int, N), v)),
        ("map! into itself", identity, (f, v) -> map!(f, v)),
        ("map of two", +, (f, v) -> map(f, v, 1:N)),
        ("broadcast", identity, (f, v) -> f.(v)),
        ("broadcast!", identity, (f, v) -> (w = zeros(Int, N); w .= f.(v))),
        ("comprehension", identity, (f, v) -> [f(x) for x in v]),
        ("foreach", identity, (f, v) -> foreach(f, v)),
        ("sum", identity, (f, v) -> sum(f, v)),
        ("mapreduce", identity, (f, v) -> mapreduce(f, max, v)),
        ("reduce", +, (f, v) -> reduce(f, v)),
        ("foldl", +, (f, v) -> foldl(f, v)),
        ("foldr", +, (f, v) -> foldr(f, v)),
        ("accumulate", +, (f, v) -> accumulate(f, v)),
        ("accumulate!", +, (f, v) -> accumulate!(f, zeros(Int, N), v)),
        ("maximum", identity, (f, v) -> maximum(f, v)),
        ("extrema", identity, (f, v) -> extrema(f, v)),
        ("argmax", identity, (f, v) -> argmax(f, v)),
        ("findmax", identity, (f, v) -> findmax(f, v)),
        ("any", x -> false, (f, v) -> any(f, v)),
        ("all", x -> true, (f, v) -> all(f, v)),
        ("count", isodd, (f, v) -> count(f, v)),
        ("filter", isodd, (f, v) -> filter(f, v)),
        ("filter!", isodd, (f, v) -> filter!(f, v)),
        ("findall", isodd, (f, v) -> findall(f, v)),
        ("findfirst", x -> false, (f, v) -> findfirst(f, v)),
        ("findlast", x -> false, (f, v) -> findlast(f, v)),
        ("findnext", x -> false, (f, v) -> findnext(f, v, 2)),
        ("replace", identity, (f, v) -> replace(f, v)),
        ("replace!", identity, (f, v) -> replace!(f, v)),
        ("unique", identity, (f, v) -> unique(f, v)),
        ("unique!", identity, (f, v) -> unique!(f, v)),
        ("allunique", identity, (f, v) -> allunique(f, v)),
        ("allequal", x -> 0, (f, v) -> allequal(f, v)),
        ("sort! by", x -> -x, (f, v) -> sort!(v; by = f)),
        ("sort! lt", isless, (f, v) -> sort!(v; lt = f)),
        ("sort! short, lt", isless, (f, v) -> (resize!(v, 30); sort!(v; lt = f))),
        ("sort by", x -> -x, (f, v) -> sort(v; by = f)),
        ("sortperm", x -> -x, (f, v) -> sortperm(v; by = f)),
        ("partialsort!", x -> -x, (f, v) -> partialsort!(v, 500; by = f)),
        ("issorted", identity, (f, v) -> issorted(v; by = f)),
        ("searchsortedfirst", identity, (f, v) -> searchsortedfirst(v, 700; by = f)),
        ("insorted", identity, (f, v) -> insorted(700, v; by = f)),
        ("mapslices", identity, (f, v) -> mapslices(x -> (f(1); x), reshape(collect(1:N), 100, 10); dims = 1)),
        ("ntuple", x -> x, (f, v) -> ntuple(i -> (f(1); v[i]), 12)),
        ("sum over dims", identity, (f, v) -> sum(f, v; dims = 1)),
        ("zip", identity, (f, v) -> foreach(((a, b),) -> f(a), zip(v, v))),
        ("deleteat! by a generator", identity, (f, v) -> deleteat!(v, (f(i) for i in 1:2:N))),
        ("append! of a generator", identity, (f, v) -> append!(v, (f(i) for i in 1:N))),
        ("copyto! of a generator", identity, (f, v) -> copyto!(v, (f(i) for i in 1:N))),
        ("setindex! by a vector", identity, (f, v) -> setindex!(v, map(f, 1:N), 1:N)))
    v = fresh()
    say(name, () -> call(shrinking(v, g), v))
end

# A key whose `isequal` empties the dictionary that is being searched.
struct Key; n::Int; end
const TABLE = Dict{Key,Int}()
const ARMED = Ref(false)
Base.hash(::Key, h::UInt) = h
Base.isequal(a::Key, b::Key) = (ARMED[] && (ARMED[] = false; empty!(TABLE); sizehint!(TABLE, 0)); a.n == b.n)
for (name, call) in (("Dict: getindex", () -> TABLE[Key(90)]), ("Dict: haskey", () -> haskey(TABLE, Key(90))), ("Dict: get", () -> get(TABLE, Key(90), 0)),
        ("Dict: setindex!", () -> TABLE[Key(200)] = 1), ("Dict: delete!", () -> delete!(TABLE, Key(90))))
    ARMED[] = false; foreach(i -> TABLE[Key(i)] = i, 1:100); ARMED[] = true
    say(name, call)
end

# A view, whose own check passes, of an array that has become shorter.
for (name, call) in (("view: w[N]", w -> w[N]), ("view: sum", sum), ("view: collect", collect), ("view: w[N] = 1", w -> w[N] = 1), ("view: copy", copy), ("view: iterate", w -> foreach(identity, w)))
    v = fresh(); w = view(v, 1:N); shrink!(v)
    say(name, () -> call(w))
end
let v = fresh(), w = view(v, 1:2:N); shrink!(v); say("view with a step: w[end]", () -> w[end]) end
let v = fresh(), w = view(v, collect(1:N)); shrink!(v); say("view by a vector: w[end]", () -> w[end]) end
let v = UInt8.(rand('a':'z', N)), s = Base.CodeUnits(String(copy(v))); say("codeunits", () -> s[N]) end
let b = trues(N), w = view(b, 1:N); resize!(b, 1); say("BitVector: view", () -> w[N]) end
let v = fresh(), it = Iterators.partition(v, 7); shrink!(v); say("partition", () -> foreach(sum, it)) end
let v = fresh(), r = Iterators.reverse(v), s = iterate(r); shrink!(v); say("reverse: iterate", () -> iterate(r, s[2])) end
let v = fresh(), e = pairs(v), s = iterate(e); shrink!(v); say("pairs: iterate", () -> iterate(e, s[2])) end
let v = fresh(), r = reinterpret(UInt8, v); say("reinterpret", () -> (shrink!(v); r[8N])) end
