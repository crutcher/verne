# Lowers one outside program with rc1, statement by statement, as rc1 itself does: each statement is lowered when those before it have run.
#
#     julia lower.jl PROGRAM.jl OUT.jls            a script: its statements
#     julia lower.jl --docs INPUTS.txt OUT.jls     an example of the documentation: inputs, with a line of `\x01` after each
#
# OUT.jls has a list of inputs, each `(silent, steps)`. An optional (:setup, prefix) record precedes the list.
# A step is `(:thunk, CodeInfo)`, `(:value, x)` for a literal, or `(:cant, why)`.
# A script is one input. After a statement that throws, a script is over, and an example goes on with its next input.
using Serialization
include("../definition/tools/setup.jl")

# Execution can change the code and its literals. Freeze each step
# before it runs. Keep one serializer so separate steps can share
# objects. The setup pass can discard steps, hence the indices.
const YARDSTICK_STEPS = Serialization.Serializer(IOBuffer())
const YARDSTICK_COUNT = Ref(0)

function save_step!(steps, kind, @nospecialize(x))
    try
        serialize(YARDSTICK_STEPS, x)
        YARDSTICK_COUNT[] += 1
        push!(steps, (kind, YARDSTICK_COUNT[]))
    catch
        push!(steps, (:cant, "a lowered statement could not be saved"))
        rethrow()
    end
end

function statements!(steps, @nospecialize(x))
    x isa LineNumberNode && return
    x isa Expr && x.head === :toplevel && return foreach(y -> statements!(steps, y), x.args)
    x isa Expr && x.head in (:error, :incomplete) && (push!(steps, (:cant, "it has a syntax error")); throw(x))
    y = try
        Meta.lower(Main, x)
    catch
        push!(steps, (:cant, "a macro throws")); rethrow()
    end
    y isa Expr && y.head === :toplevel && return foreach(z -> statements!(steps, z), y.args)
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
    Core.eval(Main, y)
end

# An import may fail. Keep its thunk as the last statement of the script so
# the toy and the definition have to produce the exception themselves.
function prepare!(prefix, steps, xs)
    ScriptSetup.quiet() do
        for (i, x) in enumerate(deepcopy(prefix))
            if x.head in (:using, :import)
                try
                    invokelatest(statements!, steps, x)
                catch e
                    e isa InterruptException && rethrow()
                    length(steps) == 1 && steps[1][1] === :thunk || rethrow()
                    resize!(prefix, i - 1)
                    empty!(xs)
                    break
                end
                empty!(steps)
            else
                Core.eval(Main, x)
            end
        end
    end
end

docs = ARGS[1] == "--docs"
text = read(ARGS[end-1], String)
sources = docs ? split(text, "\n\x01\n"; keepempty = false) : [text]
prefix = Expr[]
function yardstick_input(s)
    steps = Any[]
    xs = Meta.parseall(s; mod = Main, filename = docs ? "REPL" : "program.jl").args
    docs || append!(prefix, ScriptSetup.take!(xs, dirname(abspath(ARGS[end-1]))))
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
        for x in xs
            invokelatest(statements!, steps, x)
        end
    catch e
        # rc1 throws here too, when it runs the last step
        e isa InterruptException && rethrow()
    end
    (endswith(rstrip(s), ';'), steps)
end
inputs = map(yardstick_input, sources)
foreach(((_, steps),) -> foreach(((kind, x),) -> kind === :cant && println(stderr, "\nCANT ", x), steps), inputs)
open(ARGS[end], "w") do io
    isempty(prefix) || serialize(io, (:setup, prefix))
    serialize(io, (:captured, inputs, take!(YARDSTICK_STEPS.io)))
end
# a type of the program's own, written into its code, can't be read back by a process that doesn't have it yet
