# A kernel that runs lowered Julia as data: one statement at a time, on an explicit stack of frames.
#
# It has no function of `Base` in it. `println`, `sort`, `Dict` and `show` are methods whose lowered
# code it runs, like the program's own. With `FRONT` on, so are Julia's parser and lowerer.
#
# It is a toy. Values, memory, the choice of a method, builtins, intrinsics and C functions are the
# host Julia's, and `LOANS` counts each of them, so that a run says what a kernel of our own would
# have to define.
module BootKernel

const FRONT = Ref(false)            # parse and lower as data too
const LIMIT = Ref(200_000_000)      # steps for one run
const STEPS = Ref(0)
const LOANS = Dict{Tuple{Symbol,Any},Int}()
const METHODS = Set{Method}()       # the methods that ran as data

loan(kind::Symbol, @nospecialize(what)) = (LOANS[(kind, what)] = get(LOANS, (kind, what), 0) + 1; nothing)

struct Unset end
const UNSET = Unset()

struct Code
    info::Core.CodeInfo
    nargs::Int
    isva::Bool
    sparams::Core.SimpleVector
    method::Union{Method,Nothing}   # `nothing` for a top-level statement
end

struct Handler
    target::Int                     # where `catch` starts
    exceptions::Int                 # how many exceptions were being handled at `try`
    scope::Any
end

mutable struct Frame
    code::Code
    pc::Int
    slots::Vector{Any}
    ssa::Vector{Any}
    handlers::Vector{Handler}
    exceptions::Vector{Any}
    world::UInt
    onreturn::Any                   # `nothing`, or what to do with the value instead of storing it
end

mutable struct State
    frames::Vector{Frame}
    done::Bool
    threw::Bool
    value::Any
    scope::Any
    steps::Int
end

# ---- Calls: which method, and its frame

const CODES = Dict{UInt,IdDict{Any,Code}}()

in_world(w::UInt, @nospecialize(f), @nospecialize(args...)) = Core._call_in_world(w, f, args...)

function choose(@nospecialize(tt), w::UInt)
    lo, hi = Ref{UInt}(0), Ref{UInt}(typemax(UInt))
    m = ccall(:jl_gf_invoke_lookup_worlds, Any, (Any, Any, Csize_t, Ptr{Csize_t}, Ptr{Csize_t}),
        tt, nothing, w, lo, hi)
    m === nothing ? nothing : m::Core.MethodMatch
end

function code_of(m::Method, @nospecialize(tt), sparams, w::UInt)
    info = if isdefined(m, :generator)
        loan(:handed_over, :generated_function)
        made = Core.Compiler.get_staged(Base.specialize_method(m, tt, sparams), w)
        # `nothing`: the generator threw, or the method has a body for that case. Running it again throws.
        made !== nothing ? made : isdefined(m, :source) ? Base.uncompressed_ir(m) :
            Base.invokelatest(m.generator, w, m, sparams..., tt.parameters...)
    else
        Base.uncompressed_ir(m)
    end
    push!(METHODS, m)
    Code(info, Int(m.nargs), m.isva, sparams, m)
end

function code_for(@nospecialize(f), args::Vector{Any}, w::UInt)
    tt = Tuple{Core.Typeof(f),Any[Core.Typeof(a) for a in args]...}
    codes = get!(IdDict{Any,Code}, CODES, w)
    known = get(codes, tt, nothing)
    known === nothing || return known::Code
    m = choose(tt, w)
    m === nothing && throw(MethodError(f, (args...,), w))
    codes[tt] = code_of(m.method, m.spec_types, m.sparams, w)
end

function frame(code::Code, @nospecialize(f), args::Vector{Any}, w::UInt, @nospecialize(onreturn = nothing))
    slots = Any[UNSET for _ in code.info.slotnames]
    slots[1] = f
    fixed = code.isva ? code.nargs - 1 : code.nargs
    for i in 2:fixed
        slots[i] = args[i-1]
    end
    code.isva && (slots[code.nargs] = (args[code.nargs-1:end]...,))
    Frame(code, 1, slots, Any[UNSET for _ in code.info.code], Handler[], Any[], w, onreturn)
end

enter!(st, fr, @nospecialize(f), args, onreturn) =
    (push!(st.frames, frame(code_for(f, args, fr.world), f, args, fr.world, onreturn)); nothing)

# `f(xs...)`: tuples and vectors at once, and anything else by `iterate`, as data
function splat!(st, fr, @nospecialize(iter), @nospecialize(f), rest::Vector{Any}, args::Vector{Any})
    while !isempty(rest)
        xs = popfirst!(rest)
        if xs isa Union{Tuple,Core.SimpleVector,NamedTuple,Vector}
            append!(args, Any[xs[i] for i in 1:length(xs)])
            continue
        end
        function next(st, r)
            r === nothing && return splat!(st, fr, iter, f, rest, args)
            push!(args, r[1])
            enter!(st, fr, iter, Any[xs, r[2]], next)
        end
        return enter!(st, fr, iter, Any[xs], next)
    end
    call!(st, fr, f, args, fr.world)
end

is_in_world(@nospecialize(f)) =
    f isa Function && nameof(f) in (:_invoke_in_world, :invoke_in_world, :_call_in_world, :_call_in_world_total)

function call!(st, fr, @nospecialize(f), args::Vector{Any}, w::UInt)
    while true
        if f === Core._apply_iterate
            loan(:builtin, f)
            return splat!(st, fr, args[1], args[2], args[3:end], Any[])
        elseif f === Core._call_latest || f === Core.invokelatest
            loan(:builtin, f)
            f, args, w = args[1], args[2:end], Base.get_world_counter()
        elseif is_in_world(f) && args[1] isa Integer
            loan(:builtin, :call_in_world)
            w, f, args = UInt(args[1]), args[2], args[3:end]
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
            return store!(fr, in_world(w, f, args...))
        elseif f === Base.rethrow
            throw(isempty(args) ? fr.exceptions[end] : args[1])
        elseif f === Base.current_exceptions
            none = Union{Ptr{Nothing},Base.InterpreterIP}[]     # the kernel keeps no backtraces
            handled = Any[(exception = e, backtrace = none) for frame in st.frames for e in frame.exceptions]
            return store!(fr, Base.ExceptionStack(handled))
        elseif f isa Core.OpaqueClosure || f === Core.Compiler.return_type || f === Core.Compiler.typeinf_ext_toplevel
            loan(:handed_over, f isa Core.OpaqueClosure ? :opaque_closure : nameof(f))
            return store!(fr, in_world(w, f, args...))
        else
            push!(st.frames, frame(code_for(f, args, w), f, args, w))
            return nothing
        end
    end
end

function invoke!(st, fr, @nospecialize(f), @nospecialize(which), args::Vector{Any}, w::UInt)
    m = which isa Method ? which :
        which isa Type ? choose(Tuple{Core.Typeof(f),which.parameters...}, w).method :
        return store!(fr, Core.invoke(f, which, args...))
    tt = Tuple{Core.Typeof(f),Any[Core.Typeof(a) for a in args]...}
    _, sparams = ccall(:jl_type_intersection_with_env, Any, (Any, Any), tt, m.sig)::Core.SimpleVector
    push!(st.frames, frame(code_of(m, tt, sparams, w), f, args, w))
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
    (t isa Type || t isa TypeVar) && fr.code.method !== nothing && !isempty(fr.code.sparams) || return t
    ccall(:jl_instantiate_type_in_env, Any, (Any, Any, Ptr{Any}), t, fr.code.method.sig, fr.code.sparams)
end

function foreign_call!(fr, s::Expr)
    name = c_name(fr, s.args[1])
    ret = c_type(fr, s.args[2])
    types = Core.svec(Any[c_type(fr, t) for t in value(fr, s.args[3])]...)
    n = length(types)
    args = Any[value(fr, a) for a in s.args[6:5+n]]
    roots = Any[value(fr, a) for a in s.args[6+n:end]]
    loan(:c_function, c_symbol(name))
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

function value_of_expr(fr, x::Expr)
    h = x.head
    h === :boundscheck && return true
    h === :the_exception && return fr.exceptions[end]
    h === :copyast && return copy(value(fr, x.args[1]))
    if h === :static_parameter
        v = fr.code.sparams[x.args[1]]
        v isa TypeVar && throw(UndefVarError(v.name, :static_parameter))
        return v
    elseif h === :isdefined
        y = x.args[1]
        y isa Core.SlotNumber && return fr.slots[y.id] !== UNSET
        y isa GlobalRef && return in_world(fr.world, isdefinedglobal, y.mod, y.name)
        y isa Expr && return !(fr.code.sparams[y.args[1]] isa TypeVar)
        return isdefined(Main, y)
    end
    if h === :call      # a type, or the list of types, written in place in a C call
        f = value(fr, x.args[1])
        f isa Core.Builtin && (loan(:builtin, f); return f(Any[value(fr, a) for a in x.args[2:end]]...))
    end
    error("BootKernel: an operand of the form ", h)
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
    fr = pop!(st.frames)
    fr.onreturn === nothing || return fr.onreturn(st, v)
    isempty(st.frames) || return store!(st.frames[end], v)
    st.done, st.value = true, v
    nothing
end

function raise!(st, @nospecialize(e))
    while !isempty(st.frames)
        fr = st.frames[end]
        if !isempty(fr.handlers)
            h = pop!(fr.handlers)
            resize!(fr.exceptions, h.exceptions)
            push!(fr.exceptions, e)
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
    s isa Expr && s.head === :(=) && (loan(:form, :assign); s = s.args[2])
    loan(:form, s isa Expr ? s.head : nameof(typeof(s)))
    if s isa Core.ReturnNode
        return!(st, value(fr, s.val))
    elseif s isa Core.GotoNode
        fr.pc = s.label
    elseif s isa Core.GotoIfNot
        fr.pc = value(fr, s.cond)::Bool ? fr.pc + 1 : s.dest
    elseif s isa Core.EnterNode
        push!(fr.handlers, Handler(s.catch_dest, length(fr.exceptions), st.scope))
        isdefined(s, :scope) && (st.scope = value(fr, s.scope))
        fr.pc += 1
    elseif s isa Core.NewvarNode
        fr.slots[s.slot.id] = UNSET
        fr.pc += 1
    elseif !(s isa Expr)
        store!(fr, value(fr, s))
    elseif s.head === :call
        call!(st, fr, value(fr, s.args[1]), Any[value(fr, a) for a in s.args[2:end]], fr.world)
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
        pop!(fr.exceptions)
        fr.pc += 1
    elseif s.head === :latestworld
        fr.code.method === nothing && (fr.world = Base.get_world_counter())
        store!(fr, nothing)
    elseif s.head === :foreigncall
        foreign_call!(fr, s)
    elseif s.head === :foreignglobal
        foreign_global!(fr, s)
    elseif s.head in NO_EFFECT
        store!(fr, nothing)
    elseif s.head in (:cfunction, :new_opaque_closure)
        loan(:handed_over, s.head)
        store!(fr, Core.eval(fr.code.method.module, s))
    else
        store!(fr, value(fr, s))
    end
    nothing
end

function step!(st::State)
    st.steps += 1
    fr = st.frames[end]
    try
        run_statement!(st, fr, fr.code.info.code[fr.pc])
    catch e
        e isa InterruptException && rethrow()
        raise!(st, e)
    end
    nothing
end

# ---- Whole programs

struct StepLimit <: Exception end
Base.showerror(io::IO, ::StepLimit) = print(io, "BootKernel: step limit")

function finish!(st::State)
    while !st.done && STEPS[] < LIMIT[]
        step!(st)
        STEPS[] += 1
    end
    st.done || throw(StepLimit())
    st.threw && throw(st.value)
    st.value
end

start(fr::Frame) = State([fr], false, false, nothing, Core.current_scope(), 0)

function run_call(@nospecialize(f), args...)
    w = Base.get_world_counter()
    args = Any[args...]
    finish!(start(frame(code_for(f, args, w), f, args, w)))
end

function run_thunk(info::Core.CodeInfo)
    code = Code(info, 0, false, Core.svec(), nothing)
    finish!(start(Frame(code, 1, Any[UNSET for _ in info.slotnames], Any[UNSET for _ in info.code],
        Handler[], Any[], Base.get_world_counter(), nothing)))
end

function lower(mod::Module, @nospecialize(x), line)
    FRONT[] || return Meta.lower(mod, x)
    r = run_call(Base.JuliaLowering.core_lowering_hook, mod, x, Base.get_world_counter(), false, line)
    r isa Core.SimpleVector ? r[1] : r
end

function run_all(mod::Module, statements, line)
    v = nothing
    for x in statements
        x isa LineNumberNode ? (line = x) : (v = run_statement(mod, x, line))
    end
    v
end

# one top-level statement, as `include` runs it
function run_statement(mod::Module, @nospecialize(x), line)
    x isa Symbol && return in_world(Base.get_world_counter(), getglobal, mod, x)
    x isa Expr || return x
    x.head === :toplevel && return run_all(mod, x.args, line)
    if x.head === :module
        loan(:handed_over, :module)
        m = Core.eval(mod, Expr(:module, x.args[1:end-1]..., Expr(:block)))
        run_all(m, x.args[end].args, line)
        return m
    end
    y = lower(mod, x, line)
    y isa Expr || return y isa Union{Symbol,GlobalRef} ? Core.eval(mod, y) : y
    y.head === :thunk && return run_thunk(y.args[1])
    y.head in (:toplevel, :module) && return run_statement(mod, y, line)
    if y.head in (:error, :incomplete)
        e = y.args[1]
        throw(e isa Exception ? e : ErrorException(startswith(string(e), "syntax: ") ? e : string("syntax: ", e)))
    end
    Core.eval(mod, y)
end

"Runs a file in `mod`. Answers `nothing`, or the exception that ended it."
function run_file(path::String; mod::Module = Main)
    source = read(path, String)
    try
        x = FRONT[] ? run_call(Base.JuliaSyntax.core_parser_hook, source, path, 1, 0, :all)[1] :
            Meta.parseall(source; filename = path)
        Base.invokelatest(run_statement, mod, x, LineNumberNode(1, Symbol(path)))
        nothing
    catch e
        e
    end
end

end
