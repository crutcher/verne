# The work of lower.jl, which loads this file into a module that has no name in `Main`. The program is the only one that lives in `Main`, so it can
# define a `+`, a `push!` or a variable `steps` of its own, and finds nothing there that a plain Julia doesn't have.
using Serialization
Base.include(@__MODULE__, "../definition/tools/setup.jl")

# Execution can change the code and its literals. Freeze each step
# before it runs. Keep one serializer so separate steps can share
# objects. The setup pass can discard steps, hence the indices.
const SAVED = Serialization.Serializer(IOBuffer())
const COUNT = Ref(0)        # the objects in it
const GIVEN = Ref(0)        # the statements that the lowerer gave, without those of the setup

# How a global of the program is written depends on what it is in the newest world. But there the program may have changed what `Base` needs to
# write anything: `Ref(x) = 1` is a new method of `Base.Ref`. Then the object is written as if the program had defined nothing yet.
function save!(@nospecialize(x))
    from, counter = position(SAVED.io), SAVED.counter
    tables = (SAVED.cycle_table, SAVED.backref_table, SAVED.pending_refs, SAVED.known_object_data)
    before = map(copy, tables)
    try
        invokelatest(serialize, SAVED, x)
    catch e
        e isa InterruptException && rethrow()
        truncate(SAVED.io, from)
        SAVED.counter = counter
        foreach((x, y) -> (empty!(x); foreach(i -> push!(x, i), y)), tables, before)
        serialize(SAVED, x)
    end
end

function save_step!(steps, kind, @nospecialize(x))
    try
        save!(x)
        COUNT[] += 1
        push!(steps, (kind, COUNT[]))
    catch
        push!(steps, (:cant, "a lowered statement could not be saved"))
        rethrow()
    end
end

# File evaluation asks for warnings. Meta.lower turns them off.
lower(@nospecialize(x), loc) = invokelatest(Core._lower, Main, x, typemax(Csize_t), true, loc)[1]

# Capture output from this expansion only, before executing its statement.
# An import in the setup prefix stays under ScriptSetup.quiet's own check.
function expand_step!(steps, @nospecialize(x), loc)
    loc === nothing && return lower(x, LineNumberNode(0, :none))
    flush(stdout)
    flush(stderr)
    Base.Libc.flush_cstdio()
    mktemp() do _, out
        mktemp() do _, err
            y = redirect_stdio(stdout = out, stderr = err) do
                lowered = lower(x, loc)
                flush(stdout)
                flush(stderr)
                Base.Libc.flush_cstdio()
                lowered
            end
            if position(out) > 0 && position(err) > 0
                push!(steps, (:cant, "one expansion writes to both streams in unknown order"))
            elseif position(out) > 0
                save_step!(steps, :stdout, read(seekstart(out), String))
            elseif position(err) > 0
                save_step!(steps, :stderr, read(seekstart(err), String))
            end
            y
        end
    end
end

function statement_list!(steps, xs, loc)
    for x in xs
        if x isa LineNumberNode
            loc = x
        else
            statements!(steps, x, loc)
        end
    end
end

function statements!(steps, @nospecialize(x), loc = nothing)
    x isa LineNumberNode && return
    x isa Expr && x.head === :toplevel && return statement_list!(steps, x.args, loc)
    x isa Expr && x.head in (:error, :incomplete) && (push!(steps, (:cant, "it has a syntax error")); throw(x))
    y = try
        expand_step!(steps, x, loc)
    catch
        push!(steps, (:cant, "a macro throws")); rethrow()
    end
    y isa Expr && y.head === :toplevel && return statement_list!(steps, y.args, loc)
    GIVEN[] += 1
    if y isa Symbol || y isa GlobalRef
        g = y isa Symbol ? GlobalRef(Main, y) : y
        y = Meta.lower(Main, :(Core.getglobal($(g.mod), $(QuoteNode(g.name)))))
    end
    if y isa Expr && y.head === :thunk
        save_step!(steps, :thunk, y.args[1])
    elseif y isa Expr && y.head === :module
        push!(steps, (:cant, "it has a `module`"))
    elseif y isa Expr && y.head === :error
        push!(steps, (:cant, "it has a syntax error"))
    elseif y isa Expr
        push!(steps, (:cant, string("a statement lowers to `", y.head, "`")))
    else
        save_step!(steps, :value, y isa QuoteNode ? y.value : y)
    end
    invokelatest(Core.eval, Main, y)
end

# An import may fail. Keep its thunk as the last statement of the script so
# the toy and the definition have to produce the exception themselves.
function prepare!(prefix, steps, xs)
    ScriptSetup.quiet() do
        for (i, x) in enumerate(deepcopy(prefix))
            if x.head in (:using, :import)
                try
                    statements!(steps, x)
                catch e
                    e isa InterruptException && rethrow()
                    length(steps) == 1 && steps[1][1] === :thunk || rethrow()
                    resize!(prefix, i - 1)
                    empty!(xs)
                    break
                end
                empty!(steps)
                GIVEN[] = 0
            else
                invokelatest(Core.eval, Main, x)
            end
        end
    end
end

function lower_input(s, docs, from, prefix)
    steps = Any[]
    xs = Meta.parseall(s; mod = Main, filename = docs ? "REPL" : "program.jl").args
    docs || append!(prefix, ScriptSetup.take!(xs, dirname(abspath(from))))
    if !isempty(prefix)
        try
            prepare!(prefix, steps, xs)
        catch e
            e isa InterruptException && rethrow()
            println(stderr, "CANT script setup failed: ", first(split(sprint(showerror, e), '\n')))
            exit(1)
        end
    end
    try
        statement_list!(steps, xs, LineNumberNode(0, :none))
    catch e
        # rc1 throws here too, when it runs the last step
        e isa InterruptException && rethrow()
    end
    (endswith(rstrip(s), ';'), steps)
end

function main(args)
    docs, from, to = args[1] == "--docs", args[end-1], args[end]
    text = read(from, String)
    prefix = Expr[]
    inputs = Any[lower_input(s, docs, from, prefix) for s in (docs ? split(text, "\n\x01\n"; keepempty = false) : [text])]
    why = [x for (_, steps) in inputs for (kind, x) in steps if kind === :cant]
    # Every statement that the lowerer gave is saved. If one is missing, the rest would run without it, and nobody would notice
    kept = count(((kind, _),) -> kind in (:thunk, :value), Iterators.flatten(steps for (_, steps) in inputs))
    isempty(why) && kept != GIVEN[] && push!(why, "of $(GIVEN[]) lowered statements $kept are saved")
    foreach(x -> println(stderr, "\nCANT ", x), why)
    open(to, "w") do io
        isempty(prefix) || serialize(io, (:setup, prefix))
        serialize(io, (:captured, inputs, take!(SAVED.io), COUNT[]))
    end
    # a type of the program's own, written into its code, can't be read back by a process that doesn't have it yet
end
