# Operations of lower's driver, for oracle.jl: Julia's scope resolution of one top-level expression,
# in a file run non-interactively (#334); JuliaLowering's, from 1.14 (#366). And a program run, as
# eval's `run` (programs.jl): lowering's runs must give what Julia gives (#335).

using Logging

const NAMES = ["x", "y", "z", "i"]

include(joinpath(@__DIR__, "programs.jl"))

# Lowering's warnings, as `julia file.jl` would print them.
struct Grab <: AbstractLogger
    msgs::Vector{String}
end
Logging.min_enabled_level(::Grab) = Logging.Warn
Logging.shouldlog(::Grab, args...) = true
Logging.handle_message(g::Grab, level, msg, args...; kw...) = push!(g.msgs, string(msg))
Logging.catch_exceptions(::Grab) = false

function module_with(known)
    m = Module()
    # A new module reads 1.13's grammar; `julia FILE`'s `Main` reads its own version's (#962: `break name`).
    isdefined(Base, :set_syntax_version) && Base.set_syntax_version(m, VersionNumber(VERSION.major, VERSION.minor))
    for (k, n) in enumerate(NAMES)
        (known >> (k - 1)) & 1 == 1 && Core.eval(m, :($(Symbol(n)) = 0))
    end
    m
end

function error_code(msg)
    # JuliaLowering's (1.14): a `local` and a `global` of one name in one scope, by the later one's kind.
    a = match(r"^syntax: (global|local) variable name `([^`]*)` conflicts with an existing (?:local|global) variable from the same scope", msg)
    a !== nothing && return a.captures[1] * ":" * a.captures[2]
    # A destructuring from a tuple literal of fewer elements (#378).
    startswith(msg, "syntax: more variables on left hand side than right hand") && return "short"
    # A call's keyword name repeated (#397).
    startswith(msg, "syntax: repeated keyword argument name") && return "repeated"
    # `&x`, address-of outside `ccall` (#405), which JuliaLowering finds before the statement's others.
    startswith(msg, "syntax: invalid syntax: unknown form `&`") && return "invalid"
    # `for outer x` with no local `x` outside (#338).
    startswith(msg, "syntax: `outer` annotations must match with a local variable") && return "outer"
    # `const` inside a function, and of a local (#1867).
    startswith(msg, "syntax: unsupported `const` inside function") && return "const_fn"
    startswith(msg, "syntax: unsupported `const` declaration on local variable") && return "const_local"
    # A global's type declared inside a function (#2351).
    startswith(msg, "syntax: type declarations for global variables must be at top level, not inside a function") && return "global_type_fn"
    # A local's type declared twice in one scope (#2080).
    startswith(msg, "syntax: multiple type declarations found for") && return "multi_type"
    # A foreign call's or global's syntax error (#2083), `expand_ccall`'s, `cglobal`'s and `@ccall`'s.
    any(p -> startswith(msg, "syntax: " * p), ("too few arguments to ccall", "ccall argument types must be a tuple",
        "C ABI prohibits vararg", "too few arguments in ccall", "more arguments than types in ccall",
        "only the trailing ccall argument type", "cglobal must have one or two arguments",
        # `@ccall`'s, JuliaLowering's `ccall_macro_parse`'s.
        "expected a return type annotation", "argument needs a type annotation", "unknown option name for ccall",
        "gc_safe must be true or false", "too many options provided to @ccall", "bad option to ccall",
        "@ccall function name must be", "interpolated value should be a variable", "expected call expression with return type")) &&
        return "foreign"
    # A static parameter assigned, or declared `local` in its method (#1519).
    startswith(msg, "syntax: cannot overwrite a static parameter") && return "static_write"
    # A destructured parameter's name (#2079) that is an argument's, a static parameter's or one destructured
    # before it; checked before `static_local`, whose text ends alike.
    d = match(r"^syntax: destructured argument name `([^`]*)` conflicts with an existing (argument|static parameter|local variable) from the same scope", msg)
    d !== nothing && return Dict("argument" => "destruct_arg:", "static parameter" => "destruct_static:", "local variable" => "destruct_local:")[d.captures[2]] * d.captures[1]
    occursin("conflicts with an existing static parameter from the same scope", msg) && return "static_local"
    # A method's own `local x` or `global x` of one of its arguments (#1054).
    b = match(r"^syntax: (global|local) variable name `([^`]*)` conflicts with an existing argument from the same scope", msg)
    b !== nothing && return "arg_" * b.captures[1] * ":" * b.captures[2]
    # A form only the top level allows (#2353): in a function, validation's; elsewhere, `module`'s.
    startswith(msg, "syntax: this syntax is only allowed at top level") && return "top_only"
    startswith(msg, "syntax: `module` is only allowed at top level") && return "module_only"
    # A named `break` or `continue` (#962): inside a loop, or outside any.
    occursin(r"^syntax: `(break|continue) .*` is not inside a `@label", msg) && return "label_in_loop"
    (startswith(msg, "syntax: labeled `break` outside of loop") || startswith(msg, "syntax: `continue` outside of a `while` or `for` loop")) &&
        return "label_outside"
    # A named tuple's syntax error (#2044), JuliaLowering's `expand_named_tuple`'s, by Verne's code.
    startswith(msg, "syntax: repeated named tuple field name") && return "syntax:0"
    startswith(msg, "syntax: invalid named tuple element") && return "syntax:1"
    startswith(msg, "syntax: invalid named tuple field name") && return "syntax:2"
    "other"
end

# One top-level expression, `src` parsed as `ex`, lowered as `julia case.jl` lowers it, with the globals in
# `known` defined: Julia's `syntax:` error (or nothing), its warnings, and the lowered code (nothing after
# an error, and no code when `Meta.parse`'s older grammar refused it: `parsed` false). `scopes` and lower_probe.jl's
# `probe` both ask through here, so that they answer by one path.
function lowering(known, src, ex; parsed = true)
    err = nothing
    g = Grab(String[])
    with_logger(g) do
        try
            include_string(module_with(known), src, "case.jl")
        catch e
            e = e isa LoadError ? e.error : e
            if e isa ErrorException && startswith(e.msg, "syntax:")
                err = e.msg
            end
        end
    end
    code = err === nothing && parsed ? Meta.lower(module_with(known), ex) : nothing
    (; err, warnings = g.msgs, code)
end

# `L:` the TLE's locals (its slots, but the temporaries), `W:` the names it warns about, `E:` its
# lowering error: each sorted. Errors when it runs don't matter here.
function scopes(known, t)
    src = text_of(t)
    # `Meta.parse` reads by 1.13's grammar, which hasn't `break name` (#962); `include_string` reads a
    # file's, so a program only the latter parses is still asked for its lowering error.
    parsed, ex = try
        true, Meta.parse(src; raise = true)
    catch e
        false, nothing
    end
    low = lowering(known, src, ex; parsed)
    low.err === nothing || return "L: W: E:" * error_code(low.err)
    parsed || return "error"
    warns = sort([match(r"`([^`]*)`", w).captures[1] for w in low.warnings if occursin("soft scope is ambiguous", w)])
    slots = String[]
    ci = low.code
    if ci isa Expr && ci.head == :thunk
        # JuliaLowering's own temporaries are unnamed or named `tmp` (the generator never uses
        # that name); 1.13's flisp named them `#...` and renamed a conflicting local `#k#x`.
        named = String[]
        for s in ci.args[1].slotnames
            n = string(s)
            r = match(r"^#\d+#(.+)$", n)
            if r !== nothing
                push!(named, r.captures[1])
            elseif !startswith(n, "#") && n != "" && n != "tmp"
                push!(named, n)
            end
        end
        slots = sort(named)
    end
    "L:" * join(slots, ",") * " W:" * join(warns, ",") * " E:-"
end

# ---- `ir`: each top-level statement's lowered code, for tools/typescript/src/ir_parity.ts (#368)

# An operand as `ir`'s `Show` writes one (crates/verne/ir): `%3`, `_1`, `Main.x` (the program's
# module is `Main`), `Int64(0x1)`, `:k`. What verne has no form for is written so that it can't equal
# one of verne's: `$(head)(...)` for an `Expr`, `quote(...)` for a `QuoteNode` of anything but a symbol.
ir_operand(x::Core.SSAValue, m) = "%" * string(x.id)
ir_operand(x::Core.SlotNumber, m) = "_" * string(x.id)
ir_operand(x::Core.Argument, m) = "_" * string(x.n)
ir_operand(x::GlobalRef, m) = (x.mod === m ? "Main" : string(nameof(x.mod))) * "." * string(x.name)
ir_operand(x::Int64, m) = "Int64(0x" * string(reinterpret(UInt64, x), base = 16) * ")"
ir_operand(x::Float64, m) = "Float64(bits 0x" * string(reinterpret(UInt64, x), base = 16) * ")"
ir_operand(x::Bool, m) = string(x)
ir_operand(::Nothing, m) = "nothing"
ir_operand(x::Module, m) = x === m ? "Main" : string(x)
ir_operand(x::Symbol, m) = ":" * string(x)
ir_operand(x::QuoteNode, m) = x.value isa Symbol ? ":" * string(x.value) :
    x.value isa LineNumberNode ? "quote(line)" : "quote(" * repr(x.value) * ")"
ir_operand(x::Core.CodeInfo, m) = "body"
ir_operand(x::Expr, m) = "\$(" * string(x.head) * ")(" * join([ir_operand(a, m) for a in x.args], ", ") * ")"
ir_operand(x, m) = "lit(" * replace(repr(x), "\n" => " ") * ")"

ir_call(f, args, m) = ir_operand(f, m) * "(" * join([ir_operand(a, m) for a in args], ", ") * ")"

# A statement as `ir`'s `Show` writes one: `Base.+(_1, 1)`, `_1 = %5`, `goto #7 if not %3`.
function ir_stmt(s, m)
    s isa Core.GotoNode && return "goto #" * string(s.label)
    s isa Core.GotoIfNot && return "goto #" * string(s.dest) * " if not " * ir_operand(s.cond, m)
    s isa Core.ReturnNode && return isdefined(s, :val) ? "return " * ir_operand(s.val, m) : "unreachable"
    s isa Core.NewvarNode && return "newvar " * ir_operand(s.slot, m)
    # A `try`'s statements (#2091): an `enter` with a scope has no form in verne, and stays an operand.
    s isa Core.EnterNode && !isdefined(s, :scope) && return "enter #" * string(s.catch_dest)
    s isa Expr || return ir_operand(s, m)
    s.head === :call && return ir_call(s.args[1], s.args[2:end], m)
    s.head === :(=) && return ir_operand(s.args[1], m) * " = " * ir_stmt(s.args[2], m)
    s.head === :latestworld && return "latestworld"
    s.head === :static_parameter && return "static_parameter " * string(s.args[1])
    s.head === :leave && all(a -> a isa Core.SSAValue, s.args) && return "leave " * join([ir_operand(a, m) for a in s.args], ", ")
    s.head === :pop_exception && length(s.args) == 1 && return "pop_exception " * ir_operand(s.args[1], m)
    s.head === :the_exception && isempty(s.args) && return "the_exception"
    s.head === :new && return "new(" * join([ir_operand(a, m) for a in s.args], ", ") * ")"
    s.head === :isdefined && length(s.args) == 1 && s.args[1] isa Core.SlotNumber && return "isdefined " * ir_operand(s.args[1], m)
    ir_operand(s, m)
end

# A `CodeInfo`, as the driver writes one: its slots' names, its statements; then the method bodies
# its statements define, in order, each as `body` and its own.
function ir_code(io, c::Core.CodeInfo, m)
    println(io, "slots ", join(string.(c.slotnames), ","))
    bodies = Core.CodeInfo[]
    for s in c.code
        println(io, ir_stmt(s, m))
        s isa Expr && append!(bodies, [a for a in s.args if a isa Core.CodeInfo])
    end
    for b in bodies
        println(io, "body")
        ir_code(io, b, m)
    end
end

# Each top-level statement lowered with `Meta.lower` in the program's module, then run, as `include`
# runs it: `top` and its code. A lowering error is `error`, and it stops at that or an exception. What
# lowers to no thunk (a literal, a name) is written as code that returns it. In hex.
function ir(t)
    m = Module()
    Core.eval(m, :(println(xs...) = nothing))
    Core.eval(m, :(print(xs...) = nothing))
    top = try
        Meta.parseall(text_of(t))
    catch
        return "error"
    end
    stmts = Any[]
    flat(x) = x isa Expr && x.head === :toplevel ? foreach(flat, x.args) : x isa LineNumberNode || push!(stmts, x)
    flat(top)
    io = IOBuffer()
    with_logger(NullLogger()) do
        ir_stmts(io, stmts, m)
    end
    bytes2hex(take!(io))
end

# `ir`'s statements, each lowered, written to `io` and run, with lowering's warnings silenced.
function ir_stmts(io, stmts, m)
    for ex in stmts
        if ex isa Expr && ex.head in (:error, :incomplete)
            println(io, "error")
            break
        end
        lw = try
            Meta.lower(m, ex)
        catch
            println(io, "error")
            break
        end
        if lw isa Expr && lw.head in (:error, :incomplete)
            println(io, "error")
            break
        end
        println(io, "top")
        if lw isa Expr && lw.head === :thunk
            ir_code(io, lw.args[1], m)
        else
            println(io, "slots ")
            println(io, "return ", ir_operand(lw isa Symbol ? GlobalRef(m, lw) : lw, m))
        end
        try
            Core.eval(m, ex)
        catch
            break
        end
    end
end

# ADR 0001, case 0016 (#3668). In an indexed update rc2 can evaluate a splatted index
# before the receiver. Write out the updates of genIndexRunProgram, including those
# inside functions and assignment chains. Leave quoted code and ordinary stores alone.
function ordered_updates(ex)
    ex isa Expr && ex.head !== :quote || return ex
    args = map(ordered_updates, ex.args)
    if ex.head in (:(+=), :(-=), :(*=)) && Meta.isexpr(args[1], :ref)
        lhs, rhs = args
        op = Symbol(first(String(ex.head)))
        a, value = gensym(:receiver), gensym(:value)
        read = Expr(:ref, a)
        write = Expr(:ref, a)
        # Save each index at the read, so Julia still resolves begin and end in
        # their indexing context. A splat saves the iterable, not each element.
        for index in lhs.args[2:end]
            splat = Meta.isexpr(index, :...)
            operand = splat ? only(index.args) : index
            i = gensym(:index)
            save = :($i = $operand; $i)
            push!(read.args, splat ? Expr(:..., save) : save)
            push!(write.args, splat ? Expr(:..., i) : i)
        end
        return quote
            $a = $(lhs.args[1])
            $value = $op($read, $rhs)
            $write = $value
            $value
        end
    end
    Expr(ex.head, args...)
end

const OPS = Dict(
    "scopes" => scopes,
    "run" => run,
    # Under a broken pipe (#3844).
    "piped" => piped,
    # Programs that ask about types (#740): run as any program.
    "types" => run,
    # The machine's run (#921): Verne runs it by its other evaluator; Julia, as any program.
    "mrun" => run,
    # Structs with parameters (#1702): run as any program.
    "params" => run,
    # Indexed assignment's programs (#2090): run as any program.
    "irun" => t -> run(t; mapexpr = ordered_updates),
    # Not one of difftest.ts's operations: tools/typescript/src/ir_parity.ts's (#368).
    "ir" => ir,
)
