# A kernel that runs lowered Julia as data: one statement at a time, on an explicit stack of frames.
#
# It has no function of `Base` in it: `println`, `sort`, `Dict` and `show` are methods whose lowered code it runs, like the program's own. It is a
# toy: values, memory, the choice of a method, builtins, intrinsics and C functions are the host Julia's, and `LOANS` counts each of them.
#
# This is a copy of the toy kernel of docs/frontier/boot-julia. It can't run whole files, and it has learned three things, to run what src/Step.antt runs:
#
#   * Where rc1's C code calls back into Julia, a function of prelude/Prelude.jl is called instead, as an ordinary call.
#   * Definitions. A thunk, as `eval` runs it, is a frame like any other. What it calls to define things is the host's own, and so are the worlds.
#   * Tasks. A task of the program is a task of the host, on whose stack the toy runs that task's calls. So `jl_switch` is the host's own.
module Toy

# Its methods say where they are from, so it's loaded under a name without folders
isdefined(Main, :Prelude) || Base.include_string(Main, read(joinpath(@__DIR__, "..", "prelude", "Prelude.jl"), String), "Prelude.jl")
const P = Main.Prelude

const LOANS = Dict{Tuple{Symbol,Any},Int}()
const SOURCES = IdDict{Method,Core.CodeInfo}()      # what each method runs. The toy asks rc1 for what isn't here
const METHODS = Set{Method}()       # the methods that it asked for

# What a run asked: which method runs for these types, and what these names mean; and the methods whose code came from a generator. An image has to know.
const QUESTIONS, ASKED, GENERATED = Base.IdSet{Any}(), Set{Tuple{Module,Symbol}}(), Base.IdSet{Method}()
const DIRECTORIES = Base.IdSet{Module}()   # modules whose public names an image must carry in binding order
const LOWERED = Any[]   # what this run asked the lowerer: module, edition, and the answer
# A type that still has a variable in it, as while `Vector{T} where T` is put together, is new each time. The question is then noted with its kind.
closed(@nospecialize(p)) = p isa Type && Base.has_free_typevars(p) ? (Base.isType(p) ? typeof(p.parameters[1]) : Any) : p
function question(@nospecialize(tt))
    tt isa Type && push!(QUESTIONS, tt isa DataType && Base.has_free_typevars(tt) ? Tuple{map(closed, collect(Any, tt.parameters))...} : tt)
    nothing
end
const STOPS_AT = Set{String}()      # C functions, at whose first call the run ends: tools/export.jl may put some here
function loan(kind::Symbol, @nospecialize(what))
    kind === :c_function && string(what) in STOPS_AT && throw(Unwritten(string(what)))
    LOANS[(kind, what)] = get(LOANS, (kind, what), 0) + 1
    nothing
end

struct Unset end
const UNSET = Unset()

struct Code
    info::Core.CodeInfo
    nargs::Int
    isva::Bool
    sparams::Core.SimpleVector
    method::Union{Method,Nothing}   # `nothing` for code at top level
end

struct Handler
    target::Int                     # where `catch` starts
    scope::Any                      # as it was at `try`
end

mutable struct Frame
    code::Code
    pc::Int
    slots::Vector{Any}
    ssa::Vector{Any}
    handlers::Vector{Handler}
    world::UInt
end

"Ends a run, without the program noticing. It's no exception of the program's, and no `catch` of it gets one."
struct Stop <: Exception
    why::String
end
Base.showerror(io::IO, e::Stop) = print(io, e.why)

"The program asked for one of `STOPS_AT`."
struct Unwritten <: Exception
    name::String
end

"A program has left, with this status. It may only do so if `MAY_LEAVE`, since its last hooks are those of this very process."
struct Left <: Exception
    status::Int
end
Base.showerror(io::IO, e::Left) = print(io, "the program exits")
const MAY_LEAVE = Ref(false)
const IN_GENERATOR = Ref(false)     # the prelude's mark 4: a generator runs

"What all tasks of a run share."
mutable struct Run
    watch::Any                      # called before each step, with the state
    main::Task                      # the host's task for the program's first call
    steps::Int
    ended::Any                      # `nothing`; or how it ended: a Stop, or whatever else a task couldn't deal with
end

"One task of a run."
mutable struct State
    frames::Vector{Frame}
    exceptions::Vector{Any}         # those being handled, the newest last
    done::Bool
    threw::Bool
    value::Any
    scope::Any
    run::Run
end

# ---- Calls: which method, and its frame

const CODES = Dict{UInt,IdDict{Any,Any}}()

in_world(w::UInt, @nospecialize(f), @nospecialize(args...)) = Core._call_in_world(w, f, args...)

function choose(@nospecialize(tt), w::UInt)
    lo, hi = Ref{UInt}(0), Ref{UInt}(typemax(UInt))
    m = ccall(:jl_gf_invoke_lookup_worlds, Any, (Any, Any, Csize_t, Ptr{Csize_t}, Ptr{Csize_t}),
        tt, nothing, w, lo, hi)
    m === nothing ? nothing : m::Core.MethodMatch
end

function code_of(m::Method, sparams)
    info = get!(() -> (push!(METHODS, m); Base.uncompressed_ir(m)), SOURCES, m)
    Code(info, Int(m.nargs), m.isva, sparams, m)
end

"The code that this call runs; or the match, if only a generator makes the code of that method."
function code_for(@nospecialize(f), args::Vector{Any}, w::UInt)
    tt = Tuple{Core.Typeof(f),Any[Core.Typeof(a) for a in args]...}
    question(tt)
    codes = get!(IdDict{Any,Any}, CODES, w)
    known = get(codes, tt, nothing)
    known isa Core.MethodMatch && push!(GENERATED, known.method)
    known === nothing || return known
    m = choose(tt, w)
    m === nothing && throw(MethodError(f, (args...,), w))
    only_generated(m.method) && push!(GENERATED, m.method)
    codes[tt] = only_generated(m.method) ? m : code_of(m.method, m.sparams)
end

function frame(code::Code, @nospecialize(f), args::Vector{Any}, w::UInt)
    slots = Any[UNSET for _ in code.info.slotnames]
    slots[1] = f
    fixed = code.isva ? code.nargs - 1 : code.nargs
    for i in 2:fixed
        slots[i] = args[i-1]
    end
    code.isva && (slots[code.nargs] = (args[code.nargs-1:end]...,))
    Frame(code, 1, slots, Any[UNSET for _ in code.info.code], Handler[], w)
end

# Many methods with a generator have a body too, for the same: the branch that `if @generated` doesn't take.
only_generated(m::Method) = !isdefined(m, :source)

"What the prelude's `generated` gets: the generator, the world of the call and of the method, the method, its static parameters, the types, the values."
function to_generate(m::Method, sparams, @nospecialize(f), args::Vector{Any}, w::UInt)
    types = Any[Core.Typeof(f); map(Core.Typeof, args)]
    m.isva && (types = Any[types[1:m.nargs-1]; (types[m.nargs:end]...,)])
    Any[m.generator, w, m.primary_world % UInt, m, sparams, Core.svec(types...), Core.svec(f, args...)]
end

"Code at top level: it has no function and no arguments, and begins in the newest world."
function enter_thunk!(st, info::Core.CodeInfo)
    code = Code(info, 0, false, Core.svec(), nothing)
    push!(st.frames, Frame(code, 1, Any[UNSET for _ in info.slotnames], Any[UNSET for _ in info.code], Handler[], Base.get_world_counter()))
    nothing
end

is_in_world(@nospecialize(f)) =
    f isa Core.Builtin && nameof(f) in (:_invoke_in_world, :invoke_in_world, :_call_in_world, :_call_in_world_total)

"""
What rc1's inference answered. An image that held all of inference would be too large for a checker, so it has this in the place of
`Core.Compiler.return_type`: a method that looks the answer up.
"""
module Recorded
    mutable struct Answer
        asked::Any
        type::Any
        next::Any
    end
    mutable struct Answers
        first::Any
    end
    const ANSWERS = Answers(nothing)
    function find(asked)
        a = ANSWERS.first
        while a !== nothing
            a.asked === asked && return a
            a = a.next
        end
        nothing
    end
    # There's one answer for all worlds. If a definition changes it, it's `Any`, which is always true
    function note!(asked, @nospecialize(type))
        a = find(asked)
        a === nothing ? (ANSWERS.first = Answer(asked, type, ANSWERS.first)) : a.type === type || (a.type = Any)
        nothing
    end
    # A program may ask about what it has just made. No image can hold that question, and `Any` is always true
    return_type(asked...) = (a = find(asked); a === nothing ? Any : a.type)
end
const MAY_NOTE = Ref{Any}(asked -> true)      # the exporter says which questions an image can hold

const SINCE = Base.get_world_counter()      # `Base` runs its parser in a world of its own, which is older than the prelude

function call!(st, fr, @nospecialize(f), args::Vector{Any}, w::UInt)
    while true
        if f === Core._apply_iterate
            loan(:builtin, f)
            if all(xs -> xs isa Union{Tuple,NamedTuple,Core.SimpleVector}, args[3:end])
                f, args = args[2], Any[x for xs in args[3:end] for x in xs]
            else
                f = P.splat
            end
        elseif f === Core.modifyfield!
            loan(:builtin, f)
            f, args = P.modify_field, length(args) == 4 ? push!(args, :not_atomic) : args
        elseif f === Core.memoryrefmodify!
            loan(:builtin, f)
            f = P.modify_memory
        elseif f === Core.modifyglobal!
            loan(:builtin, f)
            f, args = P.modify_global, args[1:4]
        elseif f === Core.Intrinsics.atomic_pointermodify
            loan(:intrinsic, f)
            f = P.modify_pointer
        elseif f === Core.finalizer
            loan(:builtin, f)
            f, args = P.add_finalizer, args[1:2]
        elseif f === Core._task
            loan(:builtin, f)
            return store!(fr, new_task(st, w, args...))
        elseif f === Core._call_latest || f === Core.invokelatest
            loan(:builtin, f)
            f, args, w = args[1], args[2:end], IN_GENERATOR[] ? w : Base.get_world_counter()
        elseif is_in_world(f) && length(args) > 1 && args[1] isa UInt
            loan(:builtin, :call_in_world)
            w = IN_GENERATOR[] && f !== Core._call_in_world_total ? w : args[1]
            f, args = args[2], args[3:end]
        elseif f === Core.current_scope
            loan(:builtin, f)
            return store!(fr, st.scope)
        elseif f === Core.invoke
            loan(:builtin, f)
            return invoke!(st, fr, args[1], args[2], args[3:end], w)
        elseif f isa Core.IntrinsicFunction
            loan(:intrinsic, f)
            return store!(fr, intrinsic(f, args))
        elseif f isa Core.Builtin
            loan(:builtin, f)
            f === applicable && question(Tuple{map(Core.Typeof, args)...})
            names_asked(args)
            return store!(fr, in_world(w, f, args...))
        elseif f === Core.Compiler.return_type
            loan(:handed_over, :return_type)
            MAY_NOTE[](args) && Recorded.note!((args...,), in_world(w, f, args...))
            f = Recorded.return_type
        elseif f isa Core.OpaqueClosure || f === Core.Compiler.typeinf_ext_toplevel
            loan(:handed_over, f isa Core.OpaqueClosure ? :opaque_closure : nameof(f))
            return store!(fr, in_world(w, f, args...))
        else
            typeof(f).name.module in (P, Recorded) && (w = max(w, SINCE))
            code = code_for(f, args, w)
            if code isa Core.MethodMatch
                f, args = P.generated, to_generate(code.method, code.sparams, f, args, w)
                w = max(w, SINCE)
                code = code_for(f, args, w)
            end
            push!(st.frames, frame(code, f, args, w))
            return nothing
        end
    end
end

function names_asked(args)
    length(args) > 1 && args[1] isa Module && args[2] isa Symbol && push!(ASKED, (args[1], args[2]))
    foreach(a -> a isa Core.CodeInfo && types_asked(a), args)
end
"The names in the types of its C calls: rc1 looks them up when it takes the code in, and writes the types in their place."
function types_asked(code::Core.CodeInfo)
    function mention(@nospecialize(x))
        x isa GlobalRef && push!(ASKED, (x.mod, x.name))
        x isa Expr || return
        foreach(mention, x.args)
        if x.head === :call && length(x.args) == 3 && x.args[2] isa GlobalRef && x.args[3] isa QuoteNode      # `Base.Cint` is `getproperty(Base, :Cint)`
            m = x.args[2]
            invokelatest(isdefinedglobal, m.mod, m.name) && names_asked(Any[invokelatest(getglobal, m.mod, m.name), x.args[3].value])
        end
    end
    for s in code.code
        s isa Expr && s.head === :(=) && (s = s.args[2])
        s isa Expr && s.head === :foreigncall && foreach(mention, s.args[2:3])
    end
end

function invoke!(st, fr, @nospecialize(f), @nospecialize(which), args::Vector{Any}, w::UInt)
    if !(which isa Method)
        # rc1 says what's wrong with the types
        which isa Type && Base.unwrap_unionall(which) <: Tuple && Tuple{Any[Core.Typeof(a) for a in args]...} <: which || return store!(fr, Core.invoke(f, which, args...))
        f isa Core.Builtin && return call!(st, fr, f, args, w)
        asked = Tuple{Core.Typeof(f),which.parameters...}
        question(asked)
        found = choose(asked, w)
        found === nothing && throw(MethodError(f, which, w))
    end
    m = which isa Method ? which : found.method
    tt = Tuple{Core.Typeof(f),Any[Core.Typeof(a) for a in args]...}
    _, sparams = ccall(:jl_type_intersection_with_env, Any, (Any, Any), tt, m.sig)::Core.SimpleVector
    only_generated(m) && return call!(st, fr, P.generated, to_generate(m, sparams, f, args, w), max(w, SINCE))
    push!(st.frames, frame(code_of(m, sparams), f, args, w))
    nothing
end

quoted(@nospecialize(x)) = x isa Symbol ? QuoteNode(x) : x
quoted_name(@nospecialize(x)) = x isa Tuple ? Expr(:tuple, map(quoted, x)...) : quoted(x)

# two intrinsics take a literal, so the host has to compile a call for each
function intrinsic(f::Core.IntrinsicFunction, args::Vector{Any})
    if f === Core.Intrinsics.llvmcall
        names = [Symbol(:a, i) for i in 1:length(args)-3]
        call = Expr(:call, GlobalRef(Core.Intrinsics, :llvmcall), args[1:3]..., names...)
        return Base.invokelatest(Core.eval(@__MODULE__, Expr(:function, Expr(:tuple, names...), call)), args[4:end]...)
    elseif f === Core.Intrinsics.cglobal
        return Core.eval(@__MODULE__,
            Expr(:call, GlobalRef(Core.Intrinsics, :cglobal), quoted_name(args[1]), args[2:end]...))
    end
    f(args...)
end

# ---- Tasks

"A task of the host that runs `f()` on the toy, as the prelude's `start_task` calls it. Until it starts, its field `code` holds the toy's own function."
function new_task(st::State, w::UInt, @nospecialize(f), size, @nospecialize(invoked...))
    isempty(invoked) || throw(Stop("the toy has no task that starts with `invoke`"))
    Threads.maxthreadid() == 1 || throw(Stop("tasks need a Julia with one thread: --threads=1,0"))
    run = st.run
    function on_its_own_stack()
        me = current_task()
        me.code = f
        try
            st = State([frame(code_for(P.start_task, Any[me], w), P.start_task, Any[me], w)], [], false, false, nothing, Core.getfield(me, :scope), run)
            finish!(st)
            throw(Stop(string("start_task, which never ends, ", st.threw ? "threw " : "answered ", repr(st.value))))
        catch e
            if run.ended === nothing
                run.ended = e
                ccall(:jl_set_next_task, Cvoid, (Any,), run.main)
                ccall(:jl_switch, Cvoid, ())
            end
        end
        # Something outside woke a task whose run is over.
        while true
            wait()
        end
    end
    # Inherit the interpreted scope. Read it back only on entry, since
    # a pre-start setter can change which methods the exporter must see.
    t = Core._task(on_its_own_stack, size)
    t.scope = st.scope
    t
end

# ---- C functions, one by one

const WRAPPERS = Dict{Any,Any}()

function c_name(fr, @nospecialize(x))
    x isa QuoteNode && return x.value
    x isa Expr && x.head === :tuple && return Tuple(Any[a isa QuoteNode ? a.value : value(fr, a) for a in x.args])
    value(fr, x)
end
c_symbol(@nospecialize(name)) = name isa Ptr ? :pointer : name isa Tuple ? Symbol(name[1]) : Symbol(name)

function c_type(fr, @nospecialize(t))
    t = value(fr, t)
    (t isa Type || t isa TypeVar) && !isempty(fr.code.sparams) || return t
    ccall(:jl_instantiate_type_in_env, Any, (Any, Any, Ptr{Any}), t, fr.code.method.sig, fr.code.sparams)
end

# C functions that are functions of the prelude's here, with the same arguments
const CALLED_BACK = Dict{Symbol,Any}(:jl_eqtable_put => P.eqtable_put, :jl_eqtable_get => P.eqtable_get, :jl_eqtable_pop => P.eqtable_pop,
    :jl_eqtable_nextind => P.eqtable_next, :jl_idset_peek_bp => P.idset_find, :jl_idset_put_key => P.idset_add, :jl_idset_put_idx => P.idset_note,
    :jl_idset_pop => P.idset_remove, :jl_gc_enable => P.gc_enable, :jl_gc_is_enabled => P.gc_is_enabled,
    :jl_enter_threaded_region => P.enter_loop, :jl_exit_threaded_region => P.exit_loop, :jl_in_threaded_region => P.in_loop)

function foreign_call!(st, fr, s::Expr)
    name = c_name(fr, s.args[1])
    ret = c_type(fr, s.args[2])
    types = Core.svec(Any[c_type(fr, t) for t in value(fr, s.args[3])]...)
    n = length(types)
    args = Any[value(fr, a) for a in s.args[6:5+n]]
    roots = Any[value(fr, a) for a in s.args[6+n:end]]
    c = c_symbol(name)
    loan(:c_function, c)
    # Runtime.antt handles jl_module_names only with all three flags clear.
    # Under the yardstick's optional cutoff, stop before walking private
    # bindings, which include the exporter's own live tables.
    if c === :jl_module_names && haskey(ENV, "UNTIL_UNWRITTEN") && length(args) == 5 && any(!iszero, args[2:4])
        throw(Unwritten("jl_module_names"))
    end
    c in (:jl_module_names, :jl_module_exports_p, :jl_module_public_p) && push!(DIRECTORIES, args[1])
    # The row constructs this result type even when no Julia code looks up its name.
    c === :jl_matching_methods && push!(ASKED, (Core, :MethodMatch))
    names_asked(args)
    c in (:jl_gf_invoke_lookup, :jl_gf_invoke_lookup_worlds, :jl_method_lookup_by_tt, :jl_matching_methods) && question(args[1])
    c === :jl_finalize_th && return call!(st, fr, P.finalize_object, args[2:2], fr.world)
    c === :jl_task_get_next && return call!(st, fr, P.next_task, args, fr.world)
    c === :jl_gensym && return call!(st, fr, P.gensym, Any[], fr.world)
    if c === :jl_tagged_gensym
        said = GC.@preserve roots args args[2] == typemax(Csize_t) ? unsafe_string(args[1]) : unsafe_string(args...)
        return call!(st, fr, P.gensym, Any[said], fr.world)
    end
    # these count for the host, but each `try` of the host's sets the count back, and `step!` has one
    c in (:jl_sigatomic_begin, :jl_sigatomic_end) && return store!(fr, nothing)
    own = get(CALLED_BACK, c, nothing)
    own === nothing || return call!(st, fr, own, args, fr.world)
    c === :jl_lower && return isdefined(P, :lower) ? call!(st, fr, P.lower, args, max(fr.world, SINCE)) : throw(Stop("the prelude has no lowerer"))
    c === :jl_gc_new_weakref_th && return call!(st, fr, P.add_weak, Any[WeakRef(args[2])], fr.world)
    if c === :jl_get_excstack        # the newest first; the toy keeps no traces
        args[1] !== current_task() && !istaskdone(args[1]) && error("Inspecting the exception stack of a task which might be running concurrently isn't allowed.")
        found = Any[]
        for e in Iterators.take(Iterators.reverse(st.exceptions), args[3])
            push!(found, e); args[2] != 0 && push!(found, Ptr{Cvoid}[], Any[])
        end
        return store!(fr, found)
    end
    c === :jl_rethrow && (isempty(st.exceptions) ? error("rethrow() not allowed outside a catch block") : throw(pop!(st.exceptions)))
    c === :jl_rethrow_other && (pop!(st.exceptions); throw(args[1]))
    c === :verne_note && return (args[2] == 4 && (IN_GENERATOR[] = args[3] === true); store!(fr, nothing))
    if IN_GENERATOR[]
        c === :jl_is_in_pure_context && return store!(fr, value(fr, s.args[2]) === Bool ? true : Int8(1))
        c === :jl_get_world_counter && return store!(fr, typemax(UInt))
        c === :jl_check_top_level_effect && error(unsafe_string(Ptr{UInt8}(args[2])), " cannot be used in a generated function")
        c === :jl_switch && error("task switch not allowed from inside staged nor pure functions")
    end
    if c === :verne_run_code
        info, sparams, all, _ = args
        return (push!(st.frames, frame(Code(info, Int(info.nargs), info.isva, sparams, nothing), all[1], collect(Any, all)[2:end], fr.world)); nothing)
    end
    c === :jl_eval_thunk && return enter_thunk!(st, args[2])
    if c === :verne_lower
        m, ex, w, warn, loc, edition = args
        ex isa Expr && ex.head === :toplevel_pure && iszero(warn) &&
            loc isa LineNumberNode || throw(Stop("rc1's lowerer, for more than the constructors of a struct or the body from a generator"))
        ccall(:jl_get_module_edition, UInt32, (Any,), m) == edition || throw(Stop("another edition than the module's"))
        ci = ccall(:jl_lower, Any, (Any, Any, UInt, Cint, Any), m, ex, w, warn, loc)[1]
        ci isa Core.CodeInfo || throw(Stop("the lowerer returned no code"))
        reply = Core.svec(ex, loc, getfield(ci, :code), getfield(ci, :slotnames), Int(getfield(ci, :nargs)))
        push!(LOWERED, (m, edition, reply))
        return store!(fr, reply)
    end
    c === :jl_get_tls_world_age && return store!(fr, fr.world)
    c === :verne_event && throw(Stop("no task can go on before something happens outside"))
    if c in (:jl_exit, :verne_exit)
        MAY_LEAVE[] || throw(Stop("the program exits"))
        return c === :jl_exit ? call!(st, fr, P.exit_program, args, fr.world) : throw(Left(args[1]))
    end
    key = (name isa Ptr ? Ptr : name, ret, types, s.args[4], s.args[5])
    wrapper = get!(WRAPPERS, key) do
        names = [Symbol(:a, i) for i in 1:n]
        target = name isa Ptr ? :pointer : quoted_name(name)
        call = Expr(:foreigncall, target, ret, types, s.args[4], s.args[5], names...)
        Core.eval(@__MODULE__, Expr(:function, Expr(:tuple, :pointer, names...), Expr(:block, call)))
    end
    GC.@preserve roots args store!(fr, Base.invokelatest(wrapper, name isa Ptr ? name : nothing, args...))
end

function foreign_global!(fr, s::Expr)
    name = c_name(fr, s.args[1])
    loan(:c_global, c_symbol(name))
    wrapper = get!(WRAPPERS, (:global, name)) do
        read = Expr(:foreignglobal, quoted_name(name), s.args[2:end]...)
        Core.eval(@__MODULE__, Expr(:function, Expr(:tuple), Expr(:block, read)))
    end
    store!(fr, Base.invokelatest(wrapper))
end

# ---- Values of operands

function value(fr::Frame, @nospecialize(x))
    x isa Core.SSAValue && return fr.ssa[x.id]
    x isa Core.Argument && return fr.slots[x.n]
    x isa QuoteNode && return x.value
    x isa GlobalRef && return in_world(fr.world, getglobal, x.mod, x.name)
    x isa Expr && return value_of_expr(fr, x)
    if x isa Core.SlotNumber
        v = fr.slots[x.id]
        v === UNSET && throw(UndefVarError(fr.code.info.slotnames[x.id], :local))
        return v
    end
    x
end

# A static parameter that the arguments don't determine is noted as `svec(T, constrained)`. It's undefined, unless `T` can be only one type.
parameter(@nospecialize(noted)) = !(noted isa Core.SimpleVector) ? noted :
    noted[2] === true && noted[1].lb === noted[1].ub ? noted[1].lb : UNSET

function value_of_expr(fr, x::Expr)
    h = x.head
    h === :boundscheck && return true
    if h === :static_parameter
        noted = fr.code.sparams[x.args[1]]
        v = parameter(noted)
        v === UNSET && throw(UndefVarError(noted[1].name, :static_parameter))
        return v
    elseif h === :isdefined
        y = x.args[1]
        y isa Core.SlotNumber && return fr.slots[y.id] !== UNSET
        y isa GlobalRef && return in_world(fr.world, isdefinedglobal, y.mod, y.name)
        y isa Expr && return parameter(fr.code.sparams[y.args[1]]) !== UNSET
        return isdefined(Main, y)
    end
    if h === :call      # a type, or the list of types, written in place in a C call
        f = value(fr, x.args[1])
        f isa Core.Builtin && (loan(:builtin, f); return f(Any[value(fr, a) for a in x.args[2:end]]...))
    end
    throw(Stop(string("the toy has no operand of the form ", h)))
end

# ---- One step

function store!(fr, @nospecialize(v))
    s = fr.code.info.code[fr.pc]
    s isa Expr && s.head === :(=) && (fr.slots[s.args[1].id] = v)
    fr.ssa[fr.pc] = v
    fr.pc += 1
    nothing
end

function return!(st, @nospecialize(v))
    pop!(st.frames)
    isempty(st.frames) || return store!(st.frames[end], v)
    st.done, st.value = true, v
    nothing
end

function raise!(st, @nospecialize(e))
    while !isempty(st.frames)
        fr = st.frames[end]
        if !isempty(fr.handlers)
            h = pop!(fr.handlers)
            push!(st.exceptions, e)
            fr.pc, st.scope = h.target, h.scope
            return nothing
        end
        pop!(st.frames)
    end
    st.done, st.threw, st.value = true, true, e
    nothing
end

const NO_EFFECT = (:meta, :loopinfo, :inbounds, :gc_preserve_begin, :gc_preserve_end, :aliasscope, :popaliasscope)

function run_statement!(st, fr, @nospecialize(s))
    s isa Expr && s.head === :(=) && (s = s.args[2])
    if s isa Core.ReturnNode
        return!(st, value(fr, s.val))
    elseif s isa Core.GotoNode
        fr.pc = s.label
    elseif s isa Core.GotoIfNot
        fr.pc = value(fr, s.cond)::Bool ? fr.pc + 1 : s.dest
    elseif s isa Core.EnterNode
        push!(fr.handlers, Handler(s.catch_dest, st.scope))
        isdefined(s, :scope) && (st.scope = value(fr, s.scope))
        store!(fr, length(st.exceptions))       # `pop_exception` names this statement
    elseif s isa Core.NewvarNode
        fr.slots[s.slot.id] = UNSET
        fr.pc += 1
    elseif !(s isa Expr)
        store!(fr, value(fr, s))
    elseif s.head === :call
        call!(st, fr, value(fr, s.args[1]), Any[value(fr, a) for a in s.args[2:end]], fr.world)
    elseif s.head === :the_exception
        store!(fr, st.exceptions[end])
    elseif s.head === :copyast
        call!(st, fr, P.copy_ast, Any[value(fr, s.args[1])], fr.world)
    elseif s.head === :new
        fields = Any[value(fr, a) for a in s.args[2:end]]
        store!(fr, ccall(:jl_new_structv, Any, (Any, Ptr{Any}, UInt32), value(fr, s.args[1]), fields, length(fields)))
    elseif s.head === :splatnew
        store!(fr, ccall(:jl_new_structt, Any, (Any, Any), value(fr, s.args[1]), value(fr, s.args[2])))
    elseif s.head === :leave
        for t in s.args
            t === nothing || (st.scope = pop!(fr.handlers).scope)
        end
        fr.pc += 1
    elseif s.head === :pop_exception
        resize!(st.exceptions, fr.ssa[s.args[1].id])
        fr.pc += 1
    elseif s.head === :latestworld
        fr.world = Base.get_world_counter()
        store!(fr, nothing)
    elseif s.head === :foreigncall
        foreign_call!(st, fr, s)
    elseif s.head === :foreignglobal
        foreign_global!(fr, s)
    elseif s.head in NO_EFFECT
        store!(fr, nothing)
    elseif s.head in (:cfunction, :new_opaque_closure)
        loan(:handed_over, s.head)
        fr.code.method === nothing && throw(Stop(string("the toy has no ", s.head, " at top level")))
        store!(fr, Core.eval(fr.code.method.module, s))
    else
        store!(fr, value(fr, s))
    end
    nothing
end

function step!(st::State)
    fr = st.frames[end]
    try
        run_statement!(st, fr, fr.code.info.code[fr.pc])
    catch e
        e isa Union{Stop,Unwritten} && rethrow()
        raise!(st, e)
    end
    nothing
end

# ---- Whole runs

function finish!(st::State)
    while !st.done
        st.run.watch(st)
        st.run.steps += 1
        step!(st)
        st.run.ended === nothing || throw(st.run.ended)     # by another task, which then switched back to this one
    end
end

"Runs a call to its end, which ends the program: other tasks go no further. Gives the number of steps, whether it threw, and what it answered or threw."
function run(watch, @nospecialize(f), args::Vector{Any}, w::UInt)
    yield()     # the host's own tasks go as far as they can, so that its queue is the program's
    IN_GENERATOR[] = false
    run = Run(watch, current_task(), 0, nothing)
    storage, run.main.storage = run.main.storage, nothing       # the program's task has none yet
    try
        st = State([frame(code_for(f, args, w), f, args, w)], [], false, false, nothing, Core.current_scope(), run)
        finish!(st)
        return run.steps, st.threw, st.value
    finally
        run.ended = Stop("the program is over")
        run.main.storage = storage
        forget_tasks()
        P.ENTRIES.first = P.GENERATED.first = nothing       # each run starts with the prelude as new
        P.ENTRIES.count = P.GENSYMS.n = P.IN_LOOP.n = 0
        P.COLLECTOR.on = true
    end
end

"Takes the tasks that a program has left out of the host's queue, and makes this one as if it had never waited."
function forget_tasks()
    waiting = Base.workqueue_for(Threads.threadid())
    @atomic waiting.lock.owned = 0      # a run may have stopped while it held this
    while !isempty(waiting)
        popfirst!(waiting)
    end
    me = current_task()
    me.queue = me.next = nothing
    setfield!(me, :result, nothing)
    me._isexception = false
end

end
