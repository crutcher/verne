# What rc1's C code does with calls back into Julia, written in Julia. A primitive that has to call a function and then go on can't be one
# move of the definition: it calls one of these instead, and this is ordinary code, with frames of its own.
# `test.jl` compares each with the original, where rc1 has one that can be called.
module Prelude
# Only the two type alias loops in show.jl use this directory.
function alias_names(m::Module)
    m === Base && return ccall(:verne_aliases, Any, ())
    Base.unsorted_names(m)
end

# Core._apply_iterate, when an argument is not a tuple, a NamedTuple or a SimpleVector (those the definition splices by itself)
function splat(iterate, f, args...)
    all = Core.svec()
    i = 1
    while i <= Core.nfields(args)
        a = Core.getfield(args, i)
        if a isa Core.Tuple || a isa Core.NamedTuple || a isa Core.SimpleVector
            all = Core._apply_iterate(iterate, Core.svec, all, a)
        elseif a isa Core.GenericMemory || a isa Core.Array
            # Core._apply_iterate reads storage, bypassing getindex and length.
            # An array can start partway into a larger buffer (julia.h:1418).
            if a isa Core.Array
                first = Core.getfield(a, :ref)
                dims = Core.getfield(a, :size)
                n = 1
                k = 1
                while k <= Core.nfields(dims)
                    n *= Core.getfield(dims, k)
                    k += 1
                end
            else
                first = Core.memoryrefnew(a)
                n = Core.getfield(a, :length)
            end
            order = a isa Core.GenericMemory{:atomic} ? :sequentially_consistent : :not_atomic
            j = 1
            while j <= n
                value = Core.memoryrefget(Core.memoryrefnew(first, j, true), order, true)
                all = Core._apply_iterate(iterate, Core.svec, all, (value,))
                j += 1
            end
        else
            next = iterate(a)
            while next !== nothing
                all = Core._apply_iterate(iterate, Core.svec, all, (Core.getfield(next, 1),))
                next = iterate(a, Core.getfield(next, 2))
            end
        end
        i += 1
    end
    return Core._apply_iterate(iterate, f, all)
end

# modifyfield!, modifyglobal! and memoryrefmodify!: read, call, and write if nothing has changed meanwhile. The pair has the place's type
# The order of an access that reads and writes, for each half of it: the strongest, or none. The rows have checked that it's one.
half(order) = order === :not_atomic ? order : :sequentially_consistent

function modify_field(x, name, op, v, order)
    T = Core.fieldtype(Core.typeof(x), name)
    order = half(order)
    old = Core.getfield(x, name, order)
    while true
        new = op(old, v)
        new isa T || throw(TypeError(:modifyfield!, "", T, new))
        r = Core.replacefield!(x, name, old, new, order, order)
        Core.getfield(r, 2) && return Pair{T, T}(old, new)
        old = Core.getfield(r, 1)
    end
end

function modify_memory(ref, op, v, order, boundscheck)
    T = Core._svec_ref(Core.typeof(ref).parameters, 2)
    order = half(order)
    old = Core.memoryrefget(ref, order, boundscheck)
    while true
        new = op(old, v)
        new isa T || throw(TypeError(:memoryrefmodify!, "", T, new))
        r = Core.memoryrefreplace!(ref, old, new, order, order, boundscheck)
        Core.getfield(r, 2) && return Pair{T, T}(old, new)
        old = Core.getfield(r, 1)
    end
end

function modify_global(m, name, op, v)
    T = Core.get_binding_type(m, name)
    old = Core.getglobal(m, name)
    while true
        new = op(old, v)
        new isa T || throw(TypeError(:modifyglobal!, GlobalRef(m, name), T, new))
        r = Core.replaceglobal!(m, name, old, new)
        Core.getfield(r, 2) && return Pair{T, T}(old, new)
        old = Core.getfield(r, 1)
    end
end

function modify_pointer(p, op, v, order)
    T = Core._svec_ref(Core.typeof(p).parameters, 1)
    old = Core.Intrinsics.atomic_pointerref(p, :sequentially_consistent)
    while true
        new = op(old, v)
        T === Any || new isa T || throw(TypeError(:atomic_pointermodify, "", T, new))
        r = Core.Intrinsics.atomic_pointerreplace(p, old, new, :sequentially_consistent, :sequentially_consistent)
        Core.getfield(r, 2) && return Pair{T, T}(old, new)
        old = Core.getfield(r, 1)
    end
end

# A task from its first move to its last: call its function, keep the result, and let `Base` wake whoever waits for it. `Base`'s hook then
# runs something else for ever, so this never comes back.
function start_task(t::Task)
    note(t, 1, true)
    failed = false
    result = nothing
    try
        t._isexception && throw(t.result)         # scheduled with an error, before it ever ran
        result = Core.isdefined(t, :invoked) ? Core.invoke(t.code, Core.getfield(t, :invoked)) : t.code()
    catch e
        failed = true
        result = e
        note(t, 2, nothing)                       # what it was handling, for `current_exceptions(t)`
    end
    Core.setfield!(t, :_isexception, failed)
    Core.setfield!(t, :result, result)
    Core.setfield!(t, :_state, failed ? 0x02 : 0x01, :release)
    try
        Core.invokelatest(Base.task_done_hook, t)
    catch e
        Core.println(Core.stderr, "fatal: error thrown and no exception handler available.")
    end
    leave(Int32(1))
end

# jl_task_get_next: ask Base's queue for a task, and if there is none, let the host do something
function next_task(try_pop, queue, is_empty)
    while true
        t = try_pop(queue)
        t === nothing || return t::Task
        wait_for_event()
    end
end

# jl_exit: Base's own hooks first, then every finalizer that is left, the newest first
function exit_program(code::Int32)
    try
        Core.invokelatest(Base._atexit, code)
    catch e
        Core.println(Core.stderr, "\natexit hook threw an error: ", e)
    end
    run_all(take(e -> e.f !== nothing))
    leave(code)
end

# Finalizers and weak references: one list for the program, the newest first, as in rc1 with one thread. The definition itself never
# collects anything, so a finalizer runs when a program asks (`finalize`) and at the end. The host may also say that nothing can reach an
# entry's object any more (`on_event`): an engine that collects says it when it's so, and names the entry by its number.
mutable struct Entry
    number::UInt
    f::Any         # the finalizer; `nothing` if `x` is a weak reference that is to be emptied
    x::Any
    next::Any      # the next older entry, or nothing
end
mutable struct Entries
    count::UInt
    first::Any
end
const ENTRIES = Entries(0, nothing)

function add_entry(f, x)
    n = ENTRIES.count + UInt(1)
    ENTRIES.count = n
    ENTRIES.first = Entry(n, f, x, ENTRIES.first)
    return nothing
end
add_finalizer(f, x) = add_entry(f, x)
add_weak(w) = (add_entry(nothing, w); w)

# take all that pass out of the list; they are linked in the same order
function take(passes)
    first = last = before = nothing
    e = ENTRIES.first
    while e !== nothing
        next = e.next
        if passes(e)
            before === nothing ? (ENTRIES.first = next) : (before.next = next)
            e.next = nothing
            last === nothing ? (first = e) : (last.next = e)
            last = e
        else
            before = e
        end
        e = next
    end
    return first
end

# only those that were there when it began, each in the newest world
function run_all(e)
    while e !== nothing
        try
            e.f === nothing ? Core.setfield!(e.x, :value, nothing) : Core.invokelatest(e.f, e.x)
        catch err
            Core.println(Core.stderr, "error in running finalizer: ", err)
        end
        e = e.next
    end
    return nothing
end

finalize_object(x) = run_all(take(e -> e.f !== nothing && e.x === x))

# What the collector runs between two statements may not switch to another task, and the task's random numbers go on as if nothing had been.
function on_event(n::UInt)
    t = ccall(:jl_get_current_task, Ref{Core.Task}, ())
    was = ccall(:jl_gc_is_in_finalizer, Int8, ()) !== Int8(0)
    dice = (:rngState0, :rngState1, :rngState2, :rngState3, :rngState4)
    before = map(x -> Core.getfield(t, x), dice)
    note(t, 3, true)
    run_all(take(e -> e.number === n))
    note(t, 3, was)
    foreach((x, d) -> Core.setfield!(t, x, d), dice, before)
    return nothing
end

# A generated function: its generator is Julia code that gets the types of the arguments, in the world of its method, and gives a CodeInfo.
# That is kept, for this method and these types, so a generator runs once, and whatever its code holds is the same at the next call.
mutable struct Generated
    method::Any
    types::Any
    code::Any
    next::Any
end
mutable struct AllGenerated
    first::Any
end
const GENERATED = AllGenerated(nothing)

function generated(generator, world::UInt, born::UInt, method, statics, types, args)
    g = GENERATED.first
    while g !== nothing
        g.method === method && g.types === types && g.code.min_world <= world <= g.code.max_world && return run_code(g.code, statics, args, born)
        g = g.next
    end
    # what a generator may not do, such as switching to another task, is refused while the mark is set
    t = ccall(:jl_get_current_task, Ref{Core.Task}, ())
    was = ccall(:jl_is_in_pure_context, Int8, ()) !== Int8(0)
    note(t, 4, true)
    code = try
        Core._apply_iterate(Base.iterate, Core._call_in_world_total, Core.svec(born, generator, world, method), statics, types)
    finally
        note(t, 4, was)
    end
    code isa Core.CodeInfo || error("As of Julia 1.12, generated functions must return `CodeInfo`. See `Base.generated_body_to_codeinfo`.")
    GENERATED.first = Generated(method, types, code, GENERATED.first)
    return run_code(code, statics, args, born)
end

# `quote ... end` without a `\$`: each time it runs, a copy that nobody else has
function copy_ast(x)
    x isa Expr || return x
    e = Core._expr(x.head)
    for a in x.args
        push!(e.args, copy_ast(a))
    end
    return e
end

# One outer macro. Evaluate its name and run its method in the newest
# world, as ast.c:999-1010 does. Keep the caller's handlers. This part
# can have effects, so an image must not supply the result of expansion.
# Decline hygiene, further expansion and syntax that would need a walk
# by the scope expander. A wholly escaped expression needs no renaming.
macro_scope() = ccall(:verne_macro_scope, Any, ())
function escaped_tree(x, depth)
    x isa Expr || return true
    depth > 0 || return false
    h = x.head
    (h === :call || h === :ref || h === :block || h === :(=) || h === :tuple) || return false
    for a in x.args
        escaped_tree(a, depth - 1) || return false
    end
    true
end

# ast.c:1004 uses the native evaluator for a macro's name, bypassing
# Core._toplevel_eval. Resolve only simple names and paths of modules.
function macro_binding(m, x, depth)
    depth > 0 || return macro_scope()
    x isa Symbol && return Core.getglobal(m, x)
    x isa GlobalRef && return Core.getglobal(x.mod, x.name)
    x isa Module && return x
    if x isa Expr && x.head === :. && length(x.args) == 2
        name = x.args[2]
        name isa QuoteNode && name.value isa Symbol || return macro_scope()
        parent = macro_binding(m, x.args[1], depth - 1)
        parent isa Module || return macro_scope()
        return Core.getglobal(parent, name.value)
    end
    macro_scope()
end

function expand_macro(x, m, recursive, inplace, scope)
    inplace == 0 && x isa Expr && x.head === :macrocall && length(x.args) >= 2 || return macro_scope()
    a = copy_ast(x).args
    loc = a[2] isa LineNumberNode ? a[2] : LineNumberNode(0)
    f = macro_binding(m, a[1], 128)
    result = f(loc, m, a[3:end]...)
    if result isa Expr && result.head === :escape && length(result.args) == 1
        tree = result.args[1]
        escaped_tree(tree, 128) || return macro_scope()
        return copy_ast(tree)
    end
    if result isa Module || result isa Number || result isa String || result isa QuoteNode || result === nothing
        return result
    end
    macro_scope()
end

# gensym(): "##" and a count, and gensym(tag) with the tag in between
mutable struct Counter
    n::Int
end
const GENSYMS = Counter(0)
function gensym()
    GENSYMS.n += 1
    return Symbol("##" * Base.string(GENSYMS.n))
end
function gensym(tag::String)
    GENSYMS.n += 1
    return Symbol("##" * tag * "#" * Base.string(GENSYMS.n))
end

# The table inside an `IdDict` (iddict.c): keys at odd places, their values after them. A key without a value was deleted, and is `nothing`.
longest_probe(n) = n <= 1024 ? 16 : n >> 6
first_place(key, n) = Core.Intrinsics.and_int(objectid(key), UInt(n - 1)) % Int * 2 + 1       # n: how many pairs fit, a power of two

# the place of the key's value, or 0
function table_find(t::Memory{Any}, key)
    n = length(t) >> 1
    n == 0 && return 0
    i = start = first_place(key, n)
    tries = 0
    while true
        isassigned(t, i) || return 0
        if t[i] === key
            isassigned(t, i + 1) && return i + 1
            key === nothing || return 0
        end
        i = i + 2 > 2n ? 1 : i + 2
        tries += 1
        (tries > longest_probe(n) || i == start) && return 0
    end
end

function table_rehash(t::Memory{Any}, n)
    new = Memory{Any}(undef, n)
    i = 1
    while i <= length(t)
        if isassigned(t, i + 1)
            new = table_put(new, t[i], t[i + 1])[1]
        end
        i += 2
    end
    return new
end

# takes the reference at place `i` away
unset(t::Memory{Any}, i::Int) = (Core.memoryrefunset!(Core.memoryrefnew(Core.memoryrefnew(t), i, true), :not_atomic, true); nothing)

# the table, which may be a new one; whether the key is new in it; and how far from its first place it went
function table_put(t::Memory{Any}, key, val)
    length(t) == 0 && (t = Memory{Any}(undef, 32))
    while true
        n = length(t) >> 1
        i = start = first_place(key, n)
        free = 0
        tries = 0
        while true
            if !isassigned(t, i)
                free == 0 && (free = i)
                break
            end
            if t[i] === key
                if isassigned(t, i + 1)
                    t[i + 1] = val
                    return (t, false, 0)
                end
                free == 0 && (free = i)
            end
            free == 0 && !isassigned(t, i + 1) && (free = i)
            i = i + 2 > 2n ? 1 : i + 2
            tries += 1
            (tries > longest_probe(n) || i == start) && break
        end
        if free != 0
            t[free] = key
            t[free + 1] = val
            return (t, true, ((free - start) & (2n - 1)) >> 1)
        end
        l = length(t)
        t = table_rehash(t, l < 32 ? 32 : (l >= 1 << 19 || l <= 1 << 8) ? 2l : 4l)
    end
end

# jl_eqtable_put
function eqtable_put(t::Memory{Any}, key, val, inserted::Ptr{Cint})
    (t, new, far) = table_put(t, key, val)
    inserted == C_NULL || unsafe_store!(inserted, new ? Cint(1) : Cint(0))
    n = length(t) >> 1
    long = 2 * trailing_zeros(n)
    n <= 1024 && long > 8 && (long = 8)
    if new && far > long        # too crowded there: make room, or drop what was deleted
        step = n > 1024 ? n >> 10 : 1
        used = live = 0
        i = 1
        while i <= 2n
            isassigned(t, i) && (used += 1)
            isassigned(t, i + 1) && (live += 1)
            i += 2step
        end
        2 * used * step > n && (t = table_rehash(t, 4 * live * step > n ? 4n : 2n))
    end
    return t
end

function eqtable_get(t::Memory{Any}, key, default)
    i = table_find(t, key)
    return i == 0 ? default : t[i]
end

function eqtable_pop(t::Memory{Any}, key, default, found::Ptr{Cint})
    i = table_find(t, key)
    found == C_NULL || unsafe_store!(found, i == 0 ? Cint(0) : Cint(1))
    i == 0 && return default
    val = t[i]
    t[i - 1] = nothing
    unset(t, i)
    return val
end

# the first place from `i` on, counted from 0, that has a value; or the largest number
function eqtable_next(t::Memory{Any}, i::UInt)
    j = (i + (i & UInt(1))) % Int
    while j < length(t) && !isassigned(t, j + 2)
        j += 2
    end
    return j >= length(t) ? typemax(UInt) : j % UInt
end

# ---- Identity sets: `list` has the members in the order in which they came. C keeps their places in a second table, `places`, to find one
# faster. Here that table stays as it was, and a member is looked for from the front. Only who reads `s.idxs` can tell.

# jl_idset_peek_bp: where it stands, counted from 0, or -1
function idset_find(list::Memory{Any}, places, key)
    i = 1
    while i <= length(list)
        isassigned(list, i) && list[i] === key && return i - 1
        i += 1
    end
    return -1
end

# jl_idset_put_key: `last` is the number of places that are used up; if the list is full, holes are closed, or it gets longer
function idset_add(list::Memory{Any}, key, last::Ptr{Csize_t}, place::Ptr{Int})
    l = length(list)
    i = unsafe_load(last) % Int
    unsafe_store!(place, i)
    if i == l
        i = 0
        k = 1
        moved = false
        while k <= l
            if isassigned(list, k)
                i += 1
                if i != k
                    moved = true
                    list[i] = list[k]
                    unset(list, k)
                end
            end
            k += 1
        end
        moved && unsafe_store!(place, -i - 1)
        if i >= div(l, 3) * 2
            longer = Memory{Any}(undef, l < 4 ? 4 : (3l) >> 1)
            k = 1
            while k <= i
                longer[k] = list[k]
                k += 1
            end
            list = longer
        end
    end
    list[i + 1] = key
    unsafe_store!(last, (i + 1) % Csize_t)
    return list
end

# jl_idset_put_idx
idset_note(list::Memory{Any}, places, i::Int) = places

# jl_idset_pop
function idset_remove(list::Memory{Any}, places, key)
    i = idset_find(list, places, key)
    i == -1 || unset(list, i + 1)
    return i
end

# Whether the program wants a collector: nobody can see one, so all that this switch does is to say how it was set before.
mutable struct Switch; on::Bool; end
const COLLECTOR = Switch(true)
gc_enable(on::Cint) = (was = COLLECTOR.on; COLLECTOR.on = on != 0; Cint(was))
gc_is_enabled() = Cint(COLLECTOR.on)

# `Threads.@threads` counts itself in and out, so that one with `:static` inside another can be refused
mutable struct Count; n::Int; end
const IN_LOOP = Count(0)
enter_loop() = (IN_LOOP.n = add_int(IN_LOOP.n, 1); nothing)
exit_loop() = (IN_LOOP.n = Core.Intrinsics.sub_int(IN_LOOP.n, 1); nothing)
in_loop() = IN_LOOP.n === 0 ? Cint(0) : Cint(1)

# A Memory over somebody else's bytes (`unsafe_wrap`): the pointer, and how many elements. A program sees it as a `Memory{T}`, never as this.
mutable struct Window
    const at::Any
    const length::Int
end

# Four things that Julia has no name for. The definition has a row for each, as for any other C function.
wait_for_event() = ccall(:verne_event, Int, ())
leave(code) = ccall(:verne_exit, Union{}, (Int32,), code)
note(t, i, x) = ccall(:verne_note, Cvoid, (Any, Int, Any), t, i, x)       # in a task's object: 1, it has begun; 2, what it's handling now; 3, the collector has it run a finalizer; 4, it runs a generator
# `born` is the world in which the code's C calls have their types
run_code(code, statics, args, born::UInt) = ccall(:verne_run_code, Any, (Any, Any, Any, UInt), code, statics, args, born)

# jl_lower. `Base._defaultctors` writes the constructors of a struct that has none of its own, and has rc1's lowerer turn them into statements while
# the program runs. That lowerer is too large for this. All that it's asked for there has one of two shapes, and these are written here as it does:
#
#   T(a, b, ...) = new(a, b, ...)      where a parametric T is new{A, B, ...}
#   T(a, b, ...) = new(...)            where a field of type F is `a isa F ? a : convert(F, a)`, and one of type Any is `a`
# The names below are imported since `Core.svec` in a method's code is a call of `getproperty`, which takes four statements.
using Core: svec, _expr, _svec_len, SSAValue, SlotNumber, GotoNode, GotoIfNot, ReturnNode, memoryrefget, memoryrefnew, memoryrefset!, _apply_iterate
using Core.Intrinsics: add_int, sle_int
const UNNAMED, SELF = Symbol(""), Symbol("#ctor-self#")
item(xs, i) = memoryrefget(memoryrefnew(getfield(xs, :ref), i, false), :not_atomic, false)
as_vector(xs) = getfield(_apply_iterate(iterate, _expr, (:block,), xs), :args)

function filled(T, n, x)
    xs = Array{T,1}(undef, n)
    i = 1
    while sle_int(i, n)
        memoryrefset!(memoryrefnew(getfield(xs, :ref), i, false), x, :not_atomic, false)
        i = add_int(i, 1)
    end
    return xs
end

function lower(mod, lambda, world, warn, loc)
    if !(lambda isa Expr && lambda.head === :lambda && item(item(lambda.args, 1), 1) === SELF)
        edition = ccall(:jl_get_module_edition, UInt32, (Any,), mod)
        reply = ccall(:verne_lower, Any, (Any, Any, UInt, Cint, Any, UInt32), mod, lambda, world, warn, loc, edition)
        # The caller takes the first result only. It writes `isva` and `edges` into the code, so that has to be new.
        return svec(code_info(reply[3], reply[4], reply[5], loc.file))
    end
    args, body = item(lambda.args, 1), item(lambda.args, 2).args
    new = item(item(body, length(body)).args, 1).args       # of the last statement, `return new(T, ...)`
    self, code = SlotNumber(1), svec()
    T = item(new, 1)
    if T isa Expr                                           # Expr(:curly, T, Expr(:static_parameter, 1), ...)
        T = T.args
        ps, i = svec(), 2
        while i <= length(T)
            code = svec(code..., item(T, i))
            ps = svec(ps..., SSAValue(i - 1))
            i += 1
        end
        code = svec(code..., _expr(:call, GlobalRef(Core, :apply_type), item(T, 1), ps...))
        T = SSAValue(i - 1)
    else
        T = self
    end
    made, slots, i = svec(T), length(args), 2
    while i <= length(new)                                  # field i - 1, whose argument is in slot i
        x = SlotNumber(i)
        if !(item(new, i) isa Symbol)
            n = _svec_len(code)
            slots += 1
            it, F, is, f = SlotNumber(slots), SSAValue(n + 2), SSAValue(n + 4), SSAValue(n + 9)
            code = svec(code...,
                GlobalRef(Core, :fieldtype), _expr(:call, SSAValue(n + 1), self, i - 1),
                GlobalRef(Core, :isa), _expr(:call, SSAValue(n + 3), x, F),
                GotoIfNot(is, n + 9),
                x, _expr(:(=), it, SSAValue(n + 6)), GotoNode(n + 11),
                GlobalRef(Base, :convert), _expr(:(=), it, _expr(:call, f, F, x)),
                it)
            x = SSAValue(n + 11)
        end
        made = svec(made..., x)
        i += 1
    end
    code = svec(code..., _expr(:new, made...), ReturnNode(SSAValue(_svec_len(code) + 1)))
    names = filled(Symbol, slots, UNNAMED)
    i = 1
    while i <= length(args)
        memoryrefset!(memoryrefnew(getfield(names, :ref), i, false), item(args, i), :not_atomic, false)
        i += 1
    end
    return svec(code_info(as_vector(code), names, length(args), loc.file))
end

# A `CodeInfo` that nobody has inferred yet. The lines of its statements stay unknown.
@eval code_info(code, slots, nargs, file) = $(Expr(:new, :(Core.CodeInfo), :code, :(Core.DebugInfo(file)), :(length(code)),
    :(filled(Core.UInt32, length(code), 0x00000000)), :slots, :(filled(Core.UInt8, length(slots), 0x08)), nothing, :(Core.Any), nothing, nothing,
    :(UInt(1)), :(typemax(UInt)), nothing, :(nargs % UInt), false, false, false, false, false, 0x00, 0x00, 0x0000, 0xffff))

end
