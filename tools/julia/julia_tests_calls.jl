# For tools/typescript/src/julia_tests.ts (#2551, layer 4): the Base, Core and stdlib methods that Julia's
# own tests, as extracted programs, call. One process reads many programs (one test file's, in practice)
# and writes, as lines of JSON:
#
#     {"id":ID, "direct":[N...]}               the methods the program's own code calls
#     {"id":ID, "direct":[...], "error":WHY}   ... as far as it got: a statement Julia couldn't type or run
#     {"node":N, "module":M, "name":F, "probe":P, "file":FILE, "line":L, "spec":S, "calls":[N...]}
#                                              a specialisation of a method (S names its types; `*`: a
#                                              dynamic site's method, any of them), numbered N in this
#                                              run, and the nodes it calls; written again when it is
#                                              found to call more
#
#     julia tools/julia/julia_tests_calls.jl < LIST          LIST: a line a program, `ID<TAB>PATH`
#
# How (precision is in the design, #2551):
# - Each program runs in a fresh module, a top-level statement at a time. A definition (`function`,
#   `struct`, `const`, `using`, `f(x) = …`) is evaluated. Any other statement is typed first, as a closure
#   over the module's globals that it reads, each given the type of its value at that point, and then
#   evaluated, its output dropped; the last one is only typed, since a `@test_throws` program's last
#   statement throws.
# - The program's own code (the statement, and the methods and closures it defines) is typed but not
#   optimised, and each call in it is resolved by its argument types (`Base._methods_by_ftype`): one
#   match is a specialisation; several, at a site Julia can't dispatch statically (an `Any`-typed
#   argument), are each a `Method`, an over-approximation; more than `MAX_MATCHES` are left out. Not
#   optimised, because an optimised body's edges hold its inlined callees' calls too. Calls made only at
#   run time (`invokelatest`, `eval`) are missed.
# - A Base specialisation's calls are its inference's edges, Julia's own record of each call it resolved,
#   inlined or not: those its cached `CodeInstance` kept, or inferred again when it kept none. Inferring
#   again is bounded (`MAX_DEPTH`, `MAX_INFER`): past the bounds a specialisation's calls are unknown, an
#   under-approximation. A dynamic site's `Method` is a node with no calls of its own. A closure of the
#   program's that Base calls (`map(x -> …, v)`) is looked through: its calls are the program's.
# - A node is a specialisation, not a method: a method's specialisations together reach far more than
#   any one does (`+(::Number, ::Number)` promotes, so its specialisations reach every type's `+`), and
#   merged they make one cycle of most of Base.
# - A helper file the program `include`s is loaded into `Main`, from beside the program, as when Julia
#   runs it. Its methods are the program's own, looked through as the program's are.
# - The test harness's own printing, `println(repr(X))`, is read as `X`: what the test needs is its value.
#   (A test that itself is `println(repr(X))` loses its printing, which is rare.)
#
# The tool joins nodes into functions by `probe`: the name a program would write for the function (`gcd`,
# `Base.divgcd`, `Base.Math.sin_kernel`), which `julia_tests.ts rank` asks Verne for.

const SINK = :__julia_tests_sink

# ---- JSON, by hand: Base has no writer.
json(io, x::AbstractString) = (print(io, '"'); for c in x
    if c == '"' print(io, "\\\"") elseif c == '\\' print(io, "\\\\") elseif c == '\n' print(io, "\\n")
    elseif c < ' ' print(io, "\\u", string(UInt32(c), base = 16, pad = 4)) else print(io, c) end
end; print(io, '"'))
json(io, x::Integer) = print(io, x)
json(io, x::Symbol) = json(io, String(x))
json(io, x::AbstractVector) = (print(io, '['); for (i, y) in enumerate(x) i > 1 && print(io, ','); json(io, y) end; print(io, ']'))
function json(io, x::Vector{Pair{String,Any}})
    print(io, '{')
    for (i, (k, v)) in enumerate(x)
        i > 1 && print(io, ',')
        json(io, k); print(io, ':'); json(io, v)
    end
    print(io, '}')
end
line_of(pairs...) = (json(stdout, Pair{String,Any}[string(k) => v for (k, v) in pairs]); println(stdout); flush(stdout))

# ---- Nodes: methods, numbered as first met.
const NODES = IdDict{Any,Int}()  # a specialisation (`MethodInstance`), or a dynamic site's `Method`
const NODE_CALLS = Dict{Int,Set{Int}}()
const WRITTEN = Dict{Int,Int}()  # a node: how many of its calls are written

"A name as written in code: `gcd`, `==`, `var\"#12\"`; qualified, `Base.divgcd`, `Base.:(==)`."
function written(name::Symbol, mod::Union{Module,Nothing})
    s = string(name)
    w = Base.isidentifier(s) ? s : Base.isoperator(name) ? (mod === nothing ? s : ":($s)") : "var\"$s\""
    return mod === nothing ? w : join(string.(fullname(mod)), ".") * "." * w
end

"A function's name as a program writes it: bare when `Main` sees the same object by it, else qualified."
function probe_name(f, name::Symbol, mod::Module)
    if isdefined(Main, name) && (try getglobal(Main, name) === f catch; false end)
        return written(name, nothing)
    end
    return written(name, mod)
end

"The function a method belongs to, and the name a program would write for it."
function function_of(m::Method)
    sig = Base.unwrap_unionall(m.sig)
    ps = sig isa DataType ? sig.parameters : Core.svec()
    ft = isempty(ps) ? nothing : Base.unwrap_unionall(ps[1])
    # `f(x; k)` is a method of `Core.kwcall`: name it for `f`.
    if ft === typeof(Core.kwcall) && length(ps) >= 3
        ft = Base.unwrap_unionall(ps[3])
    end
    # A constructor: `(::Type{T})(…)`; `Type{T}` is a `Core.TypeEq` in 1.14, not a `DataType`.
    if ft isa Type && ft !== Union{} && ft <: Type && (ft isa DataType || isdefined(Core, :TypeEq) && ft isa Core.TypeEq) &&
            !isempty(ft.parameters)
        T = Base.unwrap_unionall(ft.parameters[1])
        T isa DataType || return (m.name, written(m.name, m.module))
        w = T.name.wrapper
        return (T.name.name, probe_name(w, T.name.name, T.name.module))
    end
    if ft isa DataType && isdefined(ft, :instance)
        f = ft.instance
        n = try nameof(f) catch; m.name end
        mod = try parentmodule(f) catch; m.module end
        n isa Symbol || (n = m.name)
        # `#f#12`, a keyword method's body, is `f`'s.
        s = string(n)
        mm = match(r"^#+([^#]+)#\d+$", s)
        if mm !== nothing && isdefined(mod, Symbol(mm[1]))
            n = Symbol(mm[1])
            f = getglobal(mod, n)
        end
        return (n, probe_name(f, n, mod))
    end
    return (m.name, written(m.name, m.module))
end

"A node: a specialisation, or a `Method` that a dynamic site may reach."
function node!(x)
    get!(NODES, x) do
        n = length(NODES) + 1
        NODE_CALLS[n] = Set{Int}()
        n
    end
end

"A short, stable name for a specialisation's types (a `String`'s hash is the same in every run)."
spec_name(x) = x isa Core.MethodInstance ? string(hash(sprint(show, x.specTypes)); base = 36) : "*"

"A node's line, when it is new or calls more than its last line said: a reader joins a node's lines."
function write_node(x, n::Int)
    calls = NODE_CALLS[n]
    get(WRITTEN, n, -1) == length(calls) && return
    WRITTEN[n] = length(calls)
    m = method_of(x)
    name, probe = function_of(m)
    line_of(:node => n, :module => join(string.(fullname(m.module)), "."), :name => string(name), :probe => probe,
        :file => string(m.file), :line => Int(m.line), :spec => spec_name(x), :calls => sort!(collect(calls)))
end

# ---- Edges.
const EDGES = IdDict{Any,Vector{Any}}()

"How deeply a type nests its parameters: `Int` 0, `Vector{Int}` 1."
function depth(t, budget = 8)
    budget <= 0 && return 0
    t = Base.unwrap_unionall(t)
    t isa Union && return max(depth(t.a, budget - 1), depth(t.b, budget - 1))
    t isa DataType || return 0
    isempty(t.parameters) && return 0
    return 1 + maximum(p -> depth(p, budget - 1), t.parameters)
end

"Specialisations nesting deeper are not inferred again: `foldr` over a range reaches `Flatten{Flatten{…}}` without end."
const MAX_DEPTH = 6
"Inferences a program may ask for beyond what Julia kept, past which a specialisation's calls are unknown."
const MAX_INFER = 300
const INFERRED = Ref(0)

"The edges of a specialisation Julia already inferred: those its cached `CodeInstance`s kept."
function kept_edges(mi::Core.MethodInstance)
    isdefined(mi, :cache) || return nothing
    c = mi.cache
    while c isa Core.CodeInstance
        isdefined(c, :edges) && !isempty(c.edges) && return c.edges
        c = isdefined(c, :next) ? c.next : nothing
    end
    return nothing
end

"""
What a specialisation calls: its inference's edges, as `CodeInstance`s, `MethodInstance`s and `Method`s.
They are the ones Julia kept, when it did; else it is inferred again, unless its types nest past
`MAX_DEPTH` or the program has used up `MAX_INFER`, and then its calls are unknown.
"""
function edges_of(c)
    get!(EDGES, c) do
        es = c isa Core.CodeInstance && isdefined(c, :edges) && !isempty(c.edges) ? c.edges : nothing
        if es === nothing
            mi = c isa Core.CodeInstance ? c.def : c
            mi isa Core.MethodInstance || return Any[]
            mi.def isa Method || return Any[]
            es = kept_edges(mi)
            if es === nothing
                (depth(mi.specTypes) > MAX_DEPTH || INFERRED[] >= MAX_INFER) && return Any[]
                INFERRED[] += 1
                r = try Base.code_typed_by_type(mi.specTypes; optimize = true) catch; Any[] end
                es = isempty(r) || !(r[1][1] isa Core.CodeInfo) ? Core.svec() : r[1][1].edges
            end
        end
        Any[e for e in es if e isa Core.CodeInstance || e isa Core.MethodInstance || e isa Method]
    end
end

method_of(e) = e isa Method ? e : e isa Core.MethodInstance ? e.def : (d = e.def; d isa Core.MethodInstance ? d.def : d.def.def)
"The specialisation an edge names (a `CodeInstance`'s `MethodInstance`), or a dynamic site's `Method`."
spec_of(e) = e isa Method || e isa Core.MethodInstance ? e : (d = e.def; d isa Core.MethodInstance ? d : d.def)

"Whether a method is the program's own: defined in the program's module, or in `Main` (a helper file's), or a module inside either."
function own(m::Method, M::Module)
    mod = m.module
    while true
        (mod === M || mod === Main) && return true
        Base.is_root_module(mod) && return false  # Base, Core, a package: `parentmodule(Base) === Main`
        p = parentmodule(mod)
        p === mod && return false
        mod = p
    end
end

const DONE = IdDict{Any,Bool}()
"The program being read: its module, and its own specialisations met under Base's (a closure it passes to `map`)."
const PROGRAM = Ref{Module}(Main)
const OWN_FOUND = Any[]

"Records the graph below a Base method's specialisation `c`, once (a stack, not a recursion: it is deep)."
function visit!(c)
    todo = Any[spec_of(c)]
    while !isempty(todo)
        c = pop!(todo)
        haskey(DONE, c) && continue
        DONE[c] = true
        c isa Method && continue  # a dynamic site's: its calls are unknown
        n = node!(c)
        for e in edges_of(c)
            m = method_of(e)
            m isa Method || continue
            if own(m, PROGRAM[])
                push!(OWN_FOUND, e)
                continue
            end
            x = spec_of(e)
            push!(NODE_CALLS[n], node!(x))
            haskey(DONE, x) || push!(todo, x)
        end
    end
end

# ---- The program's own code, typed but not optimised, so that what it calls is what it says: an
# optimised body's edges hold its inlined callees' calls too.

const COMPILER = isdefined(Base, :Compiler) ? Base.Compiler : Core.Compiler

"The inferred type of an argument of a statement of `ci`."
function argtype(ci::Core.CodeInfo, x)
    x isa Core.SSAValue && return ci.ssavaluetypes[x.id]
    x isa Core.Argument && return ci.slottypes[x.n]
    x isa Core.SlotNumber && return ci.slottypes[x.id]
    if x isa GlobalRef
        return isdefinedglobal(x.mod, x.name) && isconst(x.mod, x.name) ? Core.Const(getglobal(x.mod, x.name)) : Any
    end
    x isa QuoteNode && return Core.Const(x.value)
    x isa Expr && return Any
    return Core.Const(x)
end

"Every `:call` in `x`, a statement of unoptimised code (`_2 = f(x)` holds one)."
calls!(out, x) = (x isa Expr && (x.head == :call && push!(out, x); foreach(y -> calls!(out, y), x.args)); out)

"A call site's argument types, its splats (`f(xs...)`, `Core._apply_iterate`) spread when their tuples' types are known."
function site_types(ci::Core.CodeInfo, call::Expr)
    ts = Any[COMPILER.widenconst(argtype(ci, a)) for a in call.args]
    f = argtype(ci, call.args[1])
    if f isa Core.Const && f.val === Core._apply_iterate && length(ts) >= 3
        spread = Any[ts[3]]
        for t in ts[4:end]
            t isa DataType && t <: Tuple && !Base.isvarargtype(t) && all(p -> !Base.isvarargtype(p), t.parameters) || return Any[ts[3], Vararg{Any}]
            append!(spread, t.parameters)
        end
        return spread
    end
    return ts
end

"Methods a dynamic site may reach, past which it is counted as not resolved."
const MAX_MATCHES = 30

"What a program's unoptimised body `ci` calls, into `out`; the program's own methods are looked through."
function own_calls!(out::Set{Int}, ci::Core.CodeInfo, seen::IdDict{Any,Bool})
    for call in foldl(calls!, ci.code; init = Any[])
        f = argtype(ci, call.args[1])
        f isa Core.Const && f.val isa Core.Builtin && f.val !== Core._apply_iterate && continue
        f isa Core.Const && f.val isa Core.IntrinsicFunction && continue
        ts = site_types(ci, call)
        sig = try Tuple{ts...} catch; continue end
        ms = Base._methods_by_ftype(sig, MAX_MATCHES, Base.get_world_counter())
        ms isa Vector || continue
        for match in ms
            m = match.method
            if own(m, PROGRAM[])
                own_spec!(out, match.spec_types, seen)
            else
                x = length(ms) == 1 ? COMPILER.specialize_method(match) : m
                push!(out, node!(x))
                visit!(x)
            end
        end
    end
    while !isempty(OWN_FOUND)
        e = pop!(OWN_FOUND)
        e isa Method && continue
        mi = e isa Core.MethodInstance ? e : e.def
        mi isa Core.MethodInstance && own_spec!(out, mi.specTypes, seen)
    end
end

"A specialisation of a program's own method, read once."
function own_spec!(out::Set{Int}, tt, seen::IdDict{Any,Bool})
    haskey(seen, tt) && return
    seen[tt] = true
    for (ci, _) in (try Base.code_typed_by_type(tt; optimize = false) catch; [] end)
        ci isa Core.CodeInfo && own_calls!(out, ci, seen)
    end
end

# ---- Programs.

"`println(repr(X))`, the harness's printing, as `SINK(X)`."
unharness(x) = x
function unharness(x::Expr)
    if x.head == :call && length(x.args) == 2 && x.args[1] === :println
        a = x.args[2]
        if a isa Expr && a.head == :call && length(a.args) == 2 && a.args[1] === :repr
            return Expr(:call, SINK, unharness(a.args[2]))
        end
    end
    return Expr(x.head, map(unharness, x.args)...)
end

"Whether a top-level statement defines rather than computes: it is evaluated, not typed."
function defines(x)
    x isa Expr || return false
    x.head in (:function, :macro, :struct, :abstract, :primitive, :module, :using, :import, :export, :const, :global, :toplevel) && return true
    if x.head == :(=) && x.args[1] isa Expr
        lhs = x.args[1]
        while lhs isa Expr && lhs.head in (:where, :(::))
            lhs = lhs.args[1]
        end
        return lhs isa Expr && lhs.head == :call
    end
    return false
end

"The symbols in `x`."
syms!(out, x) = (x isa Symbol ? push!(out, x) : x isa Expr ? foreach(y -> syms!(out, y), x.args) : nothing; out)

"Reads what `x` calls: typed as a closure over the globals of `M` it reads, each typed by its value."
function typed_calls!(out::Set{Int}, M::Module, x, seen::IdDict{Any,Bool})
    gs = Symbol[s for s in syms!(Set{Symbol}(), x) if s !== SINK && isdefinedglobal(M, s) && !isconst(M, s)]
    sort!(gs)
    f = Core.eval(M, Expr(:->, Expr(:tuple, gs...), Expr(:block, x, nothing)))
    own_spec!(out, Tuple{Core.Typeof(f), (Core.Typeof(getglobal(M, g)) for g in gs)...}, seen)
end

function statements(x)
    x isa Expr && x.head in (:toplevel, :block) ? mapreduce(statements, vcat, filter(y -> !(y isa LineNumberNode), x.args); init = Any[]) : Any[x]
end

"A top-level statement: a definition is evaluated; another is typed, then evaluated unless it is the last."
function step!(direct::Set{Int}, M::Module, x, last::Bool, seen::IdDict{Any,Bool})
    x = unharness(macroexpand(M, x))
    # A helper file goes into `Main`, as when Julia runs the program: it is then `using .Main.Helper`.
    if x isa Expr && x.head == :call && x.args[1] === :include
        Core.eval(Main, x)
        return
    end
    if defines(x)
        Core.eval(M, x)
        return
    end
    typed_calls!(direct, M, x, seen)
    last && return
    redirect_stdout(devnull) do
        Core.eval(M, x)
    end
end

function analyze(id::String, path::String)
    M = Module(:Program)
    PROGRAM[] = M
    INFERRED[] = 0
    empty!(OWN_FOUND)
    Core.eval(M, :($SINK(x) = nothing))
    direct = Set{Int}()
    seen = IdDict{Any,Bool}()
    why = nothing
    try
        xs = statements(Meta.parseall(read(path, String); filename = path))
        for (i, x) in enumerate(xs)
            # In the latest world: the statements before it defined the globals it reads.
            Base.invokelatest(step!, direct, M, x, i == length(xs), seen)
        end
    catch e
        why = sprint(showerror, e; context = :limit => true)
        why = first(split(why, '\n'))
    end
    ns = sort!(collect(direct))
    if why === nothing
        line_of(:id => id, :direct => ns)
    else
        line_of(:id => id, :direct => ns, :error => why)
    end
    # The nodes met so far, with what they call. A method met again in a later program, by another
    # specialisation, may call more: it is written again, and the reader joins the lines.
    for (x, n) in NODES
        write_node(x, n)
    end
end

for l in eachline(stdin)
    isempty(l) && continue
    id, path = split(l, '\t'; limit = 2)
    # The program's own path, so that its `include("…")` reads from beside it, as when Julia runs it.
    task_local_storage(() -> analyze(String(id), String(path)), :SOURCE_PATH, abspath(path))
end
