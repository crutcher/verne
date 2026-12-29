# For tools/typescript/src/julia_tests.ts: reads Julia's own test files (`test/`, `stdlib/*/test`) and
# writes, for each, the shape the extractor needs, as one line of JSON: each top-level statement, and
# inside `@testset`s, `for`, `while`, `let`, `if`, `begin` and `do` blocks, each statement of the body. A
# statement has its byte span (0-based, end exclusive, in the file's UTF-8 bytes), its first line, the
# names it defines, the names it uses, and which of those no definition in the file or Base explains
# (`ext`). Every `@test`-family macro call is either a statement of its own (`test`, `throws`, `broken`,
# `skip`, `other_test`) or counted where it is buried (in a function, a `try`, an `else`, another macro).
#
#     julia tools/julia/julia_tests_read.jl ROOT FILE...     FILE relative to ROOT; one JSON line per FILE
#
# Names are found approximately (#2551): every symbol, less those a function's signature, a `let`, a
# `for`, a comprehension or an assignment binds inside the statement. Too many names only makes the
# extractor keep more setup than it needs; Julia's run of the extracted program is still the expectation.
const JS = Base.JuliaSyntax
# A module with nothing in it but what every program sees: Base's and Core's exports.
const CLEAN = Module(:Clean)
# Test's own names, which a program gets by `using Test`.
const TEST = (Base.require(Base.PkgId(Base.UUID("8dfed614-e22c-5e08-85e1-65c5234f0b40"), "Test")))

const TEST_MACROS = Dict(
    "@test" => "test", "@test_throws" => "throws", "@test_broken" => "broken", "@test_skip" => "skip",
    "@test_warn" => "other_test", "@test_nowarn" => "other_test", "@test_logs" => "other_test",
    "@test_deprecated" => "other_test", "@testset" => "testset",
)

# Symbols that are syntax, not names: `new` in a struct, a macro's own arguments.
const KEYWORDS = Set([:new, :__source__, :__module__, :end, :begin, :(:), :..., :., Symbol("'")])

# ---- JSON, by hand: Base has no writer.
json(io, x::AbstractString) = (print(io, '"'); for c in x
    if c == '"' print(io, "\\\"") elseif c == '\\' print(io, "\\\\") elseif c == '\n' print(io, "\\n")
    elseif c < ' ' print(io, "\\u", string(UInt32(c), base = 16, pad = 4)) else print(io, c) end
end; print(io, '"'))
json(io, x::Integer) = print(io, x)
json(io, x::Bool) = print(io, x)
json(io, x::Symbol) = json(io, String(x))
json(io, x::AbstractVector) = (print(io, '['); for (i, y) in enumerate(x) i > 1 && print(io, ','); json(io, y) end; print(io, ']'))
json(io, x::AbstractDict) = (print(io, '{'); for (i, (k, v)) in enumerate(sort!(collect(x), by = first))
    i > 1 && print(io, ','); json(io, string(k)); print(io, ':'); json(io, v) end; print(io, '}'))

# ---- Spans.
span(n) = (r = JS.byte_range(n); [first(r) - 1, last(r)])
kids(n) = (c = JS.children(n); c === nothing ? JS.SyntaxNode[] : c)
k(n) = JS.kind(n)
line(n) = JS.source_line(n)

"The macro's name as written, `@test` for `@test` and `Test.@test`; nothing if `n` isn't a macro call."
function macro_name(n)
    k(n) == JS.K"macrocall" || return nothing
    ex = Expr(n).args[1]
    ex isa Symbol && return String(ex)
    ex isa Expr && ex.head == :. && ex.args[end] isa QuoteNode && return string(ex.args[end].value)
    return nothing
end
test_kind(n) = (m = macro_name(n); m === nothing ? nothing : get(TEST_MACROS, m, nothing))

# ---- Names.
"The symbols a pattern (an assignment's left side, a signature's argument) binds."
function bound!(out, x)
    if x isa Symbol
        push!(out, x)
    elseif x isa Expr
        if x.head in (:tuple, :parameters, :vect, :block)
            foreach(y -> bound!(out, y), x.args)
        elseif x.head == :(::) && length(x.args) == 2
            bound!(out, x.args[1])
        elseif x.head in (:kw, :(=)) || x.head == :...
            bound!(out, x.args[1])
        elseif x.head == :call  # a definition's signature: its arguments
            foreach(y -> bound!(out, y), x.args[2:end])
        elseif x.head == :where
            bound!(out, x.args[1]); foreach(y -> bound!(out, y isa Expr && y.head == :<: ? y.args[1] : y), x.args[2:end])
        end
    end
    return out
end

"The name a definition's left side defines: `f` for `f(x)`, `Base.f(x)`, `f(x)::T where T`, `S{T} <: A`."
function defined_name(x)
    x isa Symbol && return x
    x isa Expr || return nothing
    # `(::T)(x) = …` and `(i::T)(x) = …` add a method to calls of a T: they define no name.
    x.head == :call && x.args[1] isa Expr && x.args[1].head == :(::) && return nothing
    x.head in (:call, :where, :(::), :curly, :<:) && return defined_name(x.args[1])
    x.head == :. && x.args[end] isa QuoteNode && return x.args[end].value
    return nothing
end

is_definition_lhs(x) = x isa Expr && (x.head == :call || (x.head in (:where, :(::)) && is_definition_lhs(x.args[1])))

"Every symbol `x` uses, less those it binds itself; and the macros it calls."
function uses!(out, macros, x, bound = Set{Symbol}())
    if x isa Symbol
        x in bound || push!(out, x)
    elseif x isa Expr
        h = x.head
        if h == :macrocall
            push!(macros, x.args[1] isa Symbol ? String(x.args[1]) : sprint(print, x.args[1]))
            # `@M.mac x` reads the module `M`.
            x.args[1] isa Expr && x.args[1].head == :. && uses!(out, macros, x.args[1].args[1], bound)
            foreach(y -> uses!(out, macros, y, bound), x.args[2:end])
        elseif h in (:function, :(->), :macro) || (h == :(=) && is_definition_lhs(x.args[1]))
            inner = union(bound, bound!(Set{Symbol}(), x.args[1]))
            # A macro's own name, `m` of `macro m(e)`, is no use: the file defines it as `@m`.
            h == :macro && (n = defined_name(x.args[1]); n === nothing || push!(inner, n))
            # `(i::T)(x) = …` binds `i` too.
            c = x.args[1]
            while c isa Expr && c.head in (:where, :(::)) && !(c.head == :(::) && length(c.args) == 2 && c.args[1] isa Symbol); c = c.args[1]; end
            c isa Expr && c.head == :call && c.args[1] isa Expr && c.args[1].head == :(::) && length(c.args[1].args) == 2 && bound!(inner, c.args[1].args[1])
            sig = x.args[1]
            while sig isa Expr && sig.head in (:where, :(::))
                sig isa Expr && sig.head == :(::) && uses!(out, macros, sig.args[2], inner)
                sig = sig.args[1]
            end
            sig isa Expr && sig.head == :call && foreach(a -> a isa Expr && a.head == :(::) && uses!(out, macros, a.args[end], inner), sig.args[2:end])  # `x::T` and `::T`
            sig isa Expr && sig.head == :call && sig.args[1] isa Expr && sig.args[1].head == :(::) && uses!(out, macros, sig.args[1].args[end], inner)  # `(i::T)(x)`
            length(x.args) > 1 && uses!(out, macros, x.args[2], union(inner, assigned(x.args[2])))
            # The code a macro writes calls what it quotes (test/bitarray.jl's `Expr(:call,
            # :check_bitop_call, …)`): a use, where the macro is expanded, of a name of the file.
            h == :macro && length(x.args) > 1 && quoted!(out, x.args[2])
        elseif h in (:let, :for)
            inner = union(bound, bound!(Set{Symbol}(), first_lhs(x.args[1])))
            uses_rhs!(out, macros, x.args[1], bound)
            uses!(out, macros, x.args[2], union(inner, assigned(x.args[2])))
        elseif h in (:generator, :flatten, :comprehension)
            inner = copy(bound)
            for spec in x.args[2:end]
                spec isa Expr && (bound!(inner, first_lhs(spec)); uses_rhs!(out, macros, spec, bound))
            end
            uses!(out, macros, x.args[1], inner)
        elseif h in (:(=), :kw) || (h isa Symbol && endswith(String(h), "=") && h ∉ (:(==), :(>=), :(<=), :(!=)))
            uses!(out, macros, x.args[1] isa Symbol ? nothing : x.args[1], bound)  # x[i] = v uses x
            uses!(out, macros, x.args[2], bound)
            h != :(=) && h != :kw && x.args[1] isa Symbol && push!(out, x.args[1])  # x += 1 reads x
        elseif h == :parameters
            foreach(a -> uses!(out, macros, a isa Expr && a.head == :kw ? a.args[2] : a, bound), x.args)
        elseif h == :. && length(x.args) == 2 && x.args[2] isa QuoteNode
            uses!(out, macros, x.args[1], bound)
        elseif h == :quote  # `:(f($x))` reads what it interpolates
            interpolated!(out, macros, x, bound)
        elseif h in (:using, :import)  # `import .Mod: x` reads the file's own module `Mod`
            for p in import_paths(x)
                local_module(p) === nothing || local_module(p) in bound || push!(out, local_module(p))
            end
        elseif h in (:inert, :line)
        else
            foreach(y -> uses!(out, macros, y, bound), x.args)
        end
    end
    return out
end
"""
The file's names that `x` quotes, `:f` or inside `:(…)`, as uses: what the code a macro writes reads.
Only the file's (`FILE_NAMES`): a quoted `:call` is no name from outside.
"""
function quoted!(out, x, inquote = false)
    if x isa Symbol
        inquote && x in FILE_NAMES && push!(out, x)
    elseif x isa QuoteNode
        x.value isa Symbol ? (x.value in FILE_NAMES && push!(out, x.value)) : quoted!(out, x.value, true)
    elseif x isa Expr
        foreach(y -> quoted!(out, y, x.head == :quote ? true : x.head === Symbol("\$") ? false : inquote), x.args)
    end
    return out
end

"""
The interpolations `\$x` in a quoted expression, as uses; and the module `M` of a macro call `M.@m` in it
(`:(M.@m(5))`, `:(@M.m)`), which the quote's expansion reads where it is evaluated, mostly in `Main`.
"""
function interpolated!(out, macros, x, bound)
    x isa Expr || return out
    if x.head === Symbol("\$")
        foreach(y -> uses!(out, macros, y, bound), x.args)
        return out
    end
    if x.head == :macrocall && x.args[1] isa Expr && x.args[1].head == :. && x.args[1].args[1] isa Symbol
        m = x.args[1].args[1]
        m in bound || push!(out, m)
    end
    foreach(y -> interpolated!(out, macros, y, bound), x.args)
    return out
end

"""
A `using` or `import`'s items, each `(path, alias, root)`: `import A.b as B` is `(A.b, :B, false)`, and
`using A: b, c as d` is `(A, nothing, true)`, the root the names are listed under, then `(b, nothing,
false)` and `(c, :d, false)`.
"""
function import_items(ex)
    out = Tuple{Any,Any,Bool}[]
    for a in ex.args
        if a isa Expr && a.head == :(:)
            push!(out, (a.args[1], nothing, true))
            for b in a.args[2:end]
                b isa Expr && b.head == :as ? push!(out, (b.args[1], b.args[2], false)) : push!(out, (b, nothing, false))
            end
        elseif a isa Expr && a.head == :as
            push!(out, (a.args[1], a.args[2], false))
        else
            push!(out, (a, nothing, false))
        end
    end
    return out
end
"The paths a `using` or `import` reads modules by: the root of a list, or every path."
import_paths(ex) = (items = import_items(ex); any(q -> q[3], items) ? [p for (p, _, root) in items if root] : [p for (p, _, _) in items])
path_parts(p) = p isa Expr && p.head == :. ? p.args : Any[p]
"""
The file's own module a path starts from, `Mod` in `.Mod.x`, or in `..Mod.x` (inside a module of the file,
`..` is `Main`: test/syntax.jl's `module Mod2 import ..Mod.x as x_from_mod end`); nothing for a package or
`.Main.X`.
"""
function local_module(p)
    a = path_parts(p)
    i = length(a) >= 3 && a[1] === :. && a[2] === :. ? 3 : 2
    return length(a) >= i && a[1] === :. && a[i] isa Symbol && a[i] !== :. && a[i] !== :Main ? a[i] : nothing
end
"""
The names a `using` or `import` binds: an alias, a listed name, or the path's last part (`using Dates` binds
`Dates`). Not under `.Main` or `..`.
"""
function import_binds(ex)
    out = Symbol[]
    for (p, alias, root) in import_items(ex)
        root && continue
        a = path_parts(p)
        # `.Main.X` is a helper file's module; `..X`, inside a module of the file, a name the file defines.
        length(a) >= 2 && a[1] === :. && (a[2] === :Main || a[2] === :.) && continue
        n = alias !== nothing ? alias : a[end]
        n isa Symbol && n !== :. && push!(out, n)
    end
    return out
end

first_lhs(spec) = spec isa Expr && spec.head == :block ? Expr(:tuple, [first_lhs(s) for s in spec.args if !(s isa LineNumberNode)]...) :
                  spec isa Expr && spec.head in (:(=), :in, :∈) ? spec.args[1] : spec
function uses_rhs!(out, macros, spec, bound)
    if spec isa Expr && spec.head == :block
        foreach(s -> uses_rhs!(out, macros, s, bound), spec.args)
    elseif spec isa Expr && spec.head in (:(=), :in, :∈)
        uses!(out, macros, spec.args[2], bound)
    end
end
"The names assigned anywhere in a body: locals there, not uses."
function assigned(x, out = Set{Symbol}())
    if x isa Expr
        if x.head in (:(=),) && !is_definition_lhs(x.args[1])
            a = x.args[1]
            (a isa Symbol || (a isa Expr && a.head in (:tuple, :(::)))) && bound!(out, a)
        elseif x.head == :local
            foreach(a -> bound!(out, a), x.args)
        end
        x.head in (:function, :(->), :quote) || foreach(y -> assigned(y, out), x.args)
    end
    return out
end

"""
A chain of properties from Base or Core, `Base.Experimental._hint_handlers`, as one name of that text;
`nothing` for anything else.
"""
function base_path(x)
    parts = Symbol[]
    while x isa Expr && x.head == :. && length(x.args) == 2 && x.args[2] isa QuoteNode && x.args[2].value isa Symbol
        pushfirst!(parts, x.args[2].value)
        x = x.args[1]
    end
    return x in (:Base, :Core) && !isempty(parts) ? Symbol(join([x; parts], ".")) : nothing
end

"Each prefix of each chain of Base's or Core's properties that `x` reads: `Base.a` and `Base.a.b` of `Base.a.b.c`'s value."
function base_paths!(out, x)
    x isa Expr || return out
    p = base_path(x)
    if p !== nothing
        parts = split(String(p), ".")
        foreach(i -> push!(out, Symbol(join(parts[1:i], "."))), 2:length(parts))
        return out
    end
    x.head in (:quote, :inert) || foreach(y -> base_paths!(out, y), x.args)
    return out
end

"""
What a change to `a` changes (`a` is `x[i]`, `x.f`, or `x` itself, of `push!(x, 1)` or `x[i] = v`): the
name `x`; or, through Base's or Core's properties, the path (`Base.Experimental._hint_handlers` of
`pop!(Base.Experimental._hint_handlers[k])`, #2551), so that only a statement that reads that path picks
it as setup, not every statement that reads Base. `nothing` for a change to Base or Core reached some
other way.
"""
function changed_root(a)
    while a isa Expr && a.head == :ref; a = a.args[1]; end
    p = base_path(a)
    p === nothing || return p
    while a isa Expr && a.head in (:ref, :.); a = a.args[1]; end
    return a isa Symbol && !(a in (:Base, :Core)) ? a : nothing
end

is_path(s) = occursin('.', String(s)) && !Base.isoperator(s)

"""
The names a module exports, from the `export` lines of its body: what a program that loads a helper
file's module reads through `using .Main.OffsetArrays` (`OffsetArray`), which the program's own lines
don't define.
"""
module_exports(ex) = sort!(unique([String(a) for e in ex.args[3].args if e isa Expr && e.head == :export for a in e.args if a isa Symbol]))

"What a statement defines at its own level: names a later statement can use."
defines(ex) = Symbol[s for s in defines_any(ex) if s isa Symbol]
function defines_any(ex)
    out = Any[]
    ex isa Expr || return out
    h = ex.head
    if h in (:function, :macro)
        n = defined_name(ex.args[1]); n === nothing || push!(out, h == :macro ? Symbol("@", n) : n)
    elseif h == :(=) && is_definition_lhs(ex.args[1])
        n = defined_name(ex.args[1]); n === nothing || push!(out, n)
    elseif h == :(=) || (endswith(String(h), "=") && h ∉ (:(==), :(>=), :(<=), :(!=), :(===)))
        a = ex.args[1]
        if a isa Symbol || (a isa Expr && a.head in (:tuple, :(::), :parameters))
            append!(out, bound!(Symbol[], a))
        elseif a isa Expr && a.head in (:ref, :.)  # x[i] = v, x.f = v: a change to x
            n = changed_root(a)
            n === nothing || push!(out, n)
        end
    elseif h in (:const, :global, :local)
        foreach(a -> append!(out, defines_any(a isa Symbol ? Expr(:(=), a, nothing) : a)), ex.args)
    elseif h == :struct
        n = defined_name(ex.args[2]); n === nothing || push!(out, n)
    elseif h == :typegroup  # 1.14's `typegroup … end`: mutually recursive structs, each defined
        foreach(a -> append!(out, defines_any(a)), ex.args[1] isa Expr ? ex.args[1].args : ex.args)
    elseif h in (:abstract, :primitive)
        n = defined_name(ex.args[1]); n === nothing || push!(out, n)
    elseif h == :module
        push!(out, ex.args[2])
    elseif h in (:using, :import)
        append!(out, import_binds(ex))
    elseif h == :macrocall && ex.args[1] === Symbol("@enum") && length(ex.args) >= 4
        # `@enum Fruit apple orange`, `@enum T::UInt8 a=1 b=2`, `@enum T begin a; b = 2 end`: the type
        # and each instance (#2551).
        t = ex.args[3]
        t isa Expr && t.head == :(::) && (t = t.args[1])
        t isa Symbol && push!(out, t)
        vals = filter(a -> !(a isa LineNumberNode), ex.args[4:end])
        length(vals) == 1 && vals[1] isa Expr && vals[1].head == :block && (vals = filter(a -> !(a isa LineNumberNode), vals[1].args))
        for v in vals
            v isa Expr && v.head == :(=) && (v = v.args[1])
            v isa Symbol && push!(out, v)
        end
    elseif h == :macrocall && length(ex.args) >= 3  # @noinline f(x) = …, @kwdef struct …
        append!(out, defines_any(ex.args[end]))
    elseif h in (:if, :elseif, :block)
        # An `if` opens no scope: what a branch assigns is bound after it (test/math.jl's `if has_fma[T]
        # my_eq = (==) else my_eq = isapprox end`, read by the tests after it).
        foreach(a -> append!(out, defines_any(a)), ex.args)
    elseif h == :call && length(ex.args) == 2 && ex.args[1] in (:eval, :(Core.eval)) && (p = parsed_literal(ex.args[2])) !== nothing
        # `eval(Meta.parse("""function my_fun28173(x) … end"""))` (test/show.jl) defines what the text does.
        append!(out, defines_any(p))
    end
    return out
end

"The code of a `Meta.parse(\"…\")` of a literal string, keywords aside (`filename = …`); `nothing` otherwise."
function parsed_literal(x)
    x isa Expr && x.head == :call && x.args[1] == :(Meta.parse) || return nothing
    s = [a for a in x.args[2:end] if !(a isa Expr && a.head in (:kw, :parameters))]
    length(s) == 1 && s[1] isa String || return nothing
    return try
        Meta.parse(s[1])
    catch
        nothing
    end
end

"""
Whether a definition adds a method to a function the file doesn't define: `Base.isless(a::T, b::T) =
…`, `<(a::T, b::T) = …` after `import Base.<`, or a call of an object, `(T::Type{<:Real})(x::R) = …`.
No later statement names such a method, so the extractor keeps it when it mentions a name it needs.
"""
function extends(ex)
    while ex isa Expr && ex.head == :macrocall && length(ex.args) >= 3; ex = ex.args[end]; end
    ex isa Expr && (ex.head == :function || (ex.head == :(=) && is_definition_lhs(ex.args[1]))) || return false
    sig = ex.args[1]
    while sig isa Expr && sig.head in (:where, :(::)); sig = sig.args[1]; end
    sig isa Expr && sig.head == :call || return false
    f = sig.args[1]
    return (f isa Expr && f.head in (:., :(::), :curly)) || (f isa Symbol && isdefined(CLEAN, f))
end

function kind_of(ex)
    ex isa Expr || return "other"
    h = ex.head
    h in (:function, :macro, :struct, :typegroup, :abstract, :primitive, :module) && return "def"
    h == :(=) && is_definition_lhs(ex.args[1]) && return "def"
    h == :const && return "def"
    h in (:using, :import) && return "using"
    h == :call && ex.args[1] == :include && return "include"
    h == :macrocall && length(ex.args) >= 3 && kind_of(ex.args[end]) == "def" && return "def"
    isempty(defines(ex)) || return "assign"
    return "other"
end

# ---- The walk.
"Every `@test`-family call inside `n`, with its line."
function tests_in(n, out = Any[])
    t = test_kind(n)
    if t !== nothing && t != "testset"
        push!(out, Dict("k" => t, "line" => line(n)))
    end
    foreach(c -> tests_in(c, out), kids(n))
    return out
end

"The names the file being read defines anywhere (`read_file` fills it): which quoted symbols are uses."
const FILE_NAMES = Set{Symbol}()

"The functions of the file being read whose definitions hold tests, by name (`read_file` fills it)."
const TESTED = Set{Symbol}()

"Fill `TESTED` from the tree: every function definition, at any depth, with a test inside it."
function tested_functions!(out, n)
    kd = k(n)
    if kd == JS.K"function" || kd == JS.K"="
        ex = Expr(n)  # not always an `Expr`: a `=` node can convert to a bare name
        if ex isa Expr && !isempty(ex.args) && (kd == JS.K"function" || is_definition_lhs(ex.args[1]))
            isempty(tests_in(n)) || (name = defined_name(ex.args[1]); name isa Symbol && push!(out, name))
            return out
        end
    end
    foreach(c -> tested_functions!(out, c), kids(n))
    return out
end

"Whether `ex` calls one of `names`."
calls_any(ex, names) = ex isa Expr && ((ex.head == :call && ex.args[1] in names) || any(a -> calls_any(a, names), ex.args))

"Every `@test`-family call inside `n`, as `tests_in` finds them: the nodes."
function test_nodes(n, out = Any[])
    t = test_kind(n)
    t !== nothing && t != "testset" && push!(out, n)
    foreach(c -> test_nodes(c, out), kids(n))
    return out
end

"Whether a `@testset` is inside `n`."
has_testset(n) = test_kind(n) == "testset" || any(has_testset, kids(n))

"The macros `n` calls outside its `@test`-family calls."
function macros_outside_tests(n, out = Set{String}())
    t = test_kind(n)
    t !== nothing && t != "testset" && return out
    m = macro_name(n)
    if m !== nothing
        ex = Expr(n).args[1]
        push!(out, ex isa Symbol ? String(ex) : sprint(print, ex))
    end
    foreach(c -> macros_outside_tests(c, out), kids(n))
    return out
end

"`@inferred X` and `@inferred T X` inside `n`: each call's span and its last argument's."
function inferred_in(n, out = Any[])
    if macro_name(n) == "@inferred"
        a = kids(n)[end]
        push!(out, [span(n)..., span(a)...])
        return out
    end
    foreach(c -> inferred_in(c, out), kids(n))
    return out
end

"""
The functions without a `!` that change their first argument, a stream: reading consumes it (`read(f, UInt8)`,
whose next call reads the next byte), writing and seeking move it. A test's expression calls them too
(`@test read(io, UInt8) == 0x55` before `@test_throws EOFError read(io, UInt8)`, #3135).
"""
const STREAM_EFFECTS = Set([:read, :readline, :readlines, :readuntil, :readavailable, :readeach, :write, :seek, :seekstart, :seekend, :skip, :skipchars, :truncate, :close, :closewrite])

"""
The names a statement may change in place: the first argument of each call of a `!` function (`push!(v, 1)`),
of a `STREAM_EFFECTS` one, or of `eval` (`Core.eval(M, :(global x::T))` changes the module `M`), qualified or not.
"""
function mutated!(out, ex)
    if ex isa Expr
        f = ex.head == :call ? ex.args[1] : nothing
        f isa Expr && f.head == :. && length(f.args) == 2 && f.args[2] isa QuoteNode && (f = f.args[2].value)
        if ex.head == :call && length(ex.args) >= 2 && f isa Symbol && (endswith(string(f), "!") || f in STREAM_EFFECTS || (f === :eval && length(ex.args) >= 3))
            a = changed_root(ex.args[2])
            a === nothing || push!(out, a)
        end
        foreach(y -> mutated!(out, y), ex.args)
    end
    return out
end

const COMPARISON_PREC = Base.operator_precedence(:(==))
"An operator Test reads as a comparison (`get_test_result`): `==`, or any undotted one of comparison precedence (`<`, `≈`, `isa`, `in`, …)."
is_comparison_op(op) = op isa Symbol && first(string(op)) != '.' && (op === :(==) || Base.operator_precedence(op) == COMPARISON_PREC)

"""
A comparison test's terms and operators (#2557), as Test's `get_test_result` sees them: `a == b`,
`(≈)(a, b)`, `a < b <= c`, `A <: B`, each under a `!` or not; and `isequal(a, b)`, `isapprox(a, b)`, which
the maintainer's decision counts with them. Test evaluates every term once and then the chain; the
program prints the verdict and then each term's `repr`. `nothing` for any other expression, or one with
a splat.
"""
function comparison(x)
    neg = false
    if k(x) == JS.K"call" && length(kids(x)) == 2 && Expr(x).args[1] === :!
        neg = true
        x = kids(x)[2]
    end
    ex = Expr(x)
    ex isa Expr || return nothing
    c = kids(x)
    any(n -> k(n) == JS.K"...", c) && return nothing
    out(ops, terms, infix) = Dict{String,Any}("neg" => neg, "ops" => string.(ops), "terms" => [span(t) for t in terms], "infix" => infix)
    if k(x) == JS.K"comparison"
        ops = ex.args[2:2:end]
        all(is_comparison_op, ops) || return nothing
        return out(ops, c[1:2:end], true)
    elseif (k(x) == JS.K"<:" || k(x) == JS.K">:") && length(c) == 2
        return out([ex.head], c, true)
    elseif k(x) == JS.K"call" && length(c) == 3 && length(ex.args) == 3
        op = ex.args[1]
        terms = JS.is_infix_op_call(x) ? c[[1, 3]] : c[[2, 3]]
        is_comparison_op(op) && return out([op], terms, true)
        op in (:isequal, :isapprox) && return out([op], terms, false)
    end
    return nothing
end

modname(a) = a isa Expr && a.head == :. ? repeat(".", count(==(:.), a.args)) * join(string.(filter(!=(:.), a.args)), ".") : string(a)

control(ex) = ex isa Expr ? (ex.head in (:break, :continue, :return) || (!(ex.head in (:for, :while, :function, :(->))) && any(control, ex.args))) : false

function names(n)
    ex = Expr(n)
    macros = Set{String}()
    use = uses!(Set{Symbol}(), macros, ex)
    return ex, use, macros
end

function statement(n, file_names)
    # `ex = @test_throws T f(x)`, whose result a later test reads (`ex.value.msg`, test/math.jl): the
    # `@test_throws` test, which also binds `ex` (`bind`) for the tests after it.
    if k(n) == JS.K"=" && length(kids(n)) == 2 && k(kids(n)[1]) == JS.K"Identifier" && test_kind(kids(n)[2]) == "throws"
        d = statement(kids(n)[2], file_names)
        d["s"], d["e"] = span(n)
        d["bind"] = string(Expr(kids(n)[1]))
        d["def"] = [d["bind"]]
        return d
    end
    t = test_kind(n)
    t == "testset" && return testset(n, file_names)
    if t !== nothing
        d = Dict{String,Any}("k" => t, "s" => span(n)[1], "e" => span(n)[2], "line" => line(n))
        args = kids(n)[2:end]
        if t == "test" || t == "throws"
            pos = [a for a in args if !(k(a) == JS.K"=")]
            kws = [a for a in args if k(a) == JS.K"="]
            x = t == "test" ? pos[1] : pos[end]
            d["x"] = span(x)
            d["kw"] = [span(a) for a in kws]
            d["kwnames"] = [string(Expr(a).args[1]) for a in kws]
            if k(x) == JS.K"call" && !isempty(kws)
                c = kids(x)
                if JS.is_infix_op_call(x)
                    d["call"] = Dict("f" => span(c[2]), "args" => [span(c[1]), span(c[3])])
                else
                    d["call"] = Dict("f" => span(c[1]), "args" => [span(a) for a in c[2:end]])
                end
            end
            t == "test" && (c = comparison(x); c === nothing || (d["cmp"] = c))
            ex, use, macros = names(x)
            for a in kws; _, u, m = names(a); union!(use, u); union!(macros, m); end
            put_names!(d, use, macros, file_names, Any[ex, (Expr(a) for a in kws)...])
            d["inf"] = inferred_in(x)
            # What the test's expression changes (`@test pop!(s, 1) == 1`), for a later test of the same
            # body that reads it (#3135): its `@test_throws KeyError pop!(s, 1)` throws only after the pop.
            mut = sort!([String(y) for y in mutated!(Set{Symbol}(), ex) if y in file_names || is_path(y)])
            isempty(mut) || (d["mut"] = mut)
        end
        return d
    end
    kd = k(n)
    # A loop that calls a helper function holding tests is a container too, so that each call in it is a
    # statement of its own: the extractor makes the helper's tests programs from the call, in the loop.
    has_tests = !isempty(tests_in(n)) || ((kd == JS.K"for" || kd == JS.K"while") && calls_any(Expr(n), TESTED))
    if !has_tests
    elseif kd == JS.K"for" || kd == JS.K"while"
        c = kids(n)
        return container(kd == JS.K"for" ? "for" : "while", n, c[end], file_names)
    elseif kd == JS.K"let"
        c = kids(n)
        return container("let", n, c[end], file_names)
    elseif kd == JS.K"call" && !isempty(kids(n)) && k(kids(n)[end]) == JS.K"do"
        return do_block(n, file_names)
    elseif kd == JS.K"if"
        c = kids(n)
        d = container("if", n, c[2], file_names)
        # Each `elseif` and `else` branch is a container of its own (`alt`): its tests run when the
        # conditions before it are false and its own is true, so its header is `if !(a) && (b)`.
        alts = Any[]
        conds = Any[(c[1], true)]
        rest = length(c) >= 3 ? c[3] : nothing
        while rest !== nothing
            if k(rest) == JS.K"elseif"
                rc = kids(rest)
                isempty(tests_in(rc[2])) || push!(alts, branch(n, rc[2], vcat(conds, [(rc[1], false)]), file_names))
                push!(conds, (rc[1], true))
                rest = length(rc) >= 3 ? rc[3] : nothing
            else
                isempty(tests_in(rest)) || push!(alts, branch(n, rest, conds, file_names))
                rest = nothing
            end
        end
        isempty(alts) || (d["alt"] = alts)
        return d
    elseif kd == JS.K"module"  # a test file's own module: its body is the program's top level
        return Dict{String,Any}("k" => "module", "s" => span(n)[1], "e" => span(n)[2], "line" => line(n),
            "body" => [statement(c, file_names) for c in kids(kids(n)[end])])
    elseif kd == JS.K"block"  # begin … end
        return Dict{String,Any}("k" => "block", "s" => span(n)[1], "e" => span(n)[2], "line" => line(n),
            "body" => [statement(c, file_names) for c in kids(n)])
    end
    ex, use, macros = names(n)
    d = Dict{String,Any}("k" => kind_of(ex), "s" => span(n)[1], "e" => span(n)[2], "line" => line(n),
        "def" => unique(defines(ex)), "inf" => inferred_in(n))
    control(ex) && (d["ctl"] = true)
    mut = mutated!(Set{Symbol}(), ex)
    # A call made for its effect, `write(io, x)`, `seek(io, 0)`, also with a `do` block (`open(fname, "w")
    # do io … end` writes the file a later `readlines(fname)` reads): its first argument may change too,
    # the first after a function given as `->` (`open(io -> write(io, "123"), f, "w")`). Not a call of a
    # helper function that holds tests, `test_indexing(T, shape)`: it is run for its tests.
    call = ex isa Expr && ex.head == :do ? ex.args[1] : ex
    if call isa Expr && call.head == :call && !(call.args[1] in TESTED)
        args = call.args[2:end]
        !isempty(args) && args[1] isa Expr && args[1].head == :(->) && (args = args[2:end])
        !isempty(args) && args[1] isa Symbol && push!(mut, args[1])
    end
    # A change to a method table or a binding (#3135): `Base.delete_method(which(f, …))` changes `f`,
    # `Base.delete_method(m)` the function `m` was found in (`del`: the picker follows `m` to the statement
    # that defines it), `Base.delete_binding(M, :x)` removes `x`, and `M.eval(ex)` may add a method in `M`.
    if call isa Expr && call.head == :call
        f = call.args[1]
        fname = f isa Expr && f.head == :. ? f.args[end] : f
        fname isa QuoteNode && (fname = fname.value)
        if fname === :delete_method && length(call.args) >= 2
            a = call.args[2]
            if a isa Symbol
                a in file_names && (d["del"] = [String(a)])
            else
                union!(mut, uses!(Set{Symbol}(), Set{String}(), a))
            end
        elseif fname === :delete_binding && length(call.args) >= 3 && call.args[3] isa QuoteNode
            push!(mut, call.args[3].value)
        elseif fname === :eval && f isa Expr && f.head == :. && f.args[1] isa Symbol
            push!(mut, f.args[1])
        end
    end
    d["mut"] = sort!([String(x) for x in mut if x in file_names || is_path(x)])
    d["k"] == "def" && extends(ex) && (d["extends"] = true)
    if ex isa Expr && ex.head == :module
        exported = module_exports(ex)
        isempty(exported) || (d["exp"] = exported)
    end
    if d["k"] == "using"
        d["mods"] = [modname(a isa Expr && a.head == :(:) ? a.args[1] : a) for a in ex.args]
    end
    put_names!(d, use, macros, file_names, Any[ex])
    buried = tests_in(n)
    if !isempty(buried)
        why = kd == JS.K"try" ? "try" : ex isa Expr && ex.head == :do ? "do" : d["k"] == "def" ? "function" : kd == JS.K"macrocall" ? "macro" : "other"
        foreach(b -> b["why"] = why, buried)
        d["buried"] = buried
        # A helper function's tests in full, as statements of their own, in `buried`'s order: the
        # extractor makes a program of each from a call of the function (#2551). Not for one that holds
        # a `@testset`, which a program can't run without Test.
        if why == "function" && !has_testset(n)
            d["tests"] = [statement(t, file_names) for t in test_nodes(n)]
            # The extractor writes each test but one as `nothing`: a macro only the tests call is no use.
            outside = macros_outside_tests(n)
            d["use"] = [u for u in d["use"] if !startswith(u, "@") || u in outside]
        end
    end
    return d
end

function container(kind, n, body, file_names)
    ex, use, macros = names(n)
    header = Expr(n).args[1]
    d = Dict{String,Any}("k" => kind, "s" => span(n)[1], "e" => span(n)[2], "line" => line(n),
        "he" => span(body)[1], "inf" => inferred_in(n), "def" => kind in ("for", "let") ? collect(bound!(Set{Symbol}(), first_lhs(header))) : Symbol[])
    hu = Set{Symbol}(); hm = Set{String}()
    if kind in ("for", "let")
        uses_rhs!(hu, hm, header, Set{Symbol}())
    else
        uses!(hu, hm, header)
    end
    put_names!(d, hu, hm, file_names, Any[header])
    d["body"] = [statement(c, file_names) for c in kids(body)]
    return d
end

"""
A call with a `do` block whose body holds tests, `setprecision(53) do … end`: a container whose header,
the call and the `do` with its arguments, is kept around the test as written. The arguments are what it
defines, as a `for`'s variables are; the call is what it uses.
"""
function do_block(n, file_names)
    ex = Expr(n)  # (:do, call, (:->, (:tuple, args…), block))
    call, lambda = ex.args[1], ex.args[2]
    body = kids(kids(n)[end])[end]
    d = Dict{String,Any}("k" => "do", "s" => span(n)[1], "e" => span(n)[2], "line" => line(n),
        "he" => span(body)[1], "inf" => inferred_in(n), "def" => collect(bound!(Set{Symbol}(), lambda.args[1])))
    hu = Set{Symbol}(); hm = Set{String}()
    uses!(hu, hm, call)
    put_names!(d, hu, hm, file_names, Any[call])
    d["body"] = [statement(c, file_names) for c in kids(body)]
    return d
end

"""
An `elseif` or `else` branch of the `if` `ifnode`, as a container whose header the extractor writes
from `cond`: each condition before it negated, and its own (for an `elseif`) as it is, each `[s, e, neg]`.
"""
function branch(ifnode, body, conds, file_names)
    hu = Set{Symbol}(); hm = Set{String}()
    foreach(((x, _),) -> uses!(hu, hm, Expr(x)), conds)
    exs = Any[Expr(x) for (x, _) in conds]
    d = Dict{String,Any}("k" => "if", "s" => span(ifnode)[1], "e" => span(ifnode)[2], "line" => line(body),
        "def" => Symbol[], "inf" => inferred_in(ifnode), "cond" => [[span(x)..., neg ? 1 : 0] for (x, neg) in conds])
    put_names!(d, hu, hm, file_names, exs)
    d["body"] = [statement(c, file_names) for c in kids(body)]
    return d
end

function testset(n, file_names)
    args = kids(n)[2:end]
    body = args[end]
    d = Dict{String,Any}("k" => "testset", "s" => span(n)[1], "e" => span(n)[2], "line" => line(n))
    if k(body) == JS.K"for"
        d["loop"] = statement(body, file_names)
    elseif k(body) == JS.K"let"
        d["loop"] = statement(body, file_names)
    elseif k(body) == JS.K"block"
        d["body"] = [statement(c, file_names) for c in kids(body)]
    else
        d["buried"] = tests_in(body); foreach(b -> b["why"] = "testset_form", d["buried"])
    end
    return d
end

"The names the file defines anywhere: a name is `ext` if neither the file nor Base nor Core defines it."
function file_defined(tree)
    out = Set{Symbol}()
    walk(n) = begin
        ex = Expr(n)
        union!(out, defines(ex))
        ex isa Expr && ex.head in (:for, :let) && union!(out, bound!(Set{Symbol}(), first_lhs(ex.args[1])))
        ex isa Expr && ex.head in (:function, :(->)) && union!(out, bound!(Set{Symbol}(), ex.args[1]))
        ex isa Expr && ex.head == :do && union!(out, bound!(Set{Symbol}(), ex.args[2].args[1]))  # `f(x) do k`'s `k`
        ex isa Expr && union!(out, assigned(ex))
        ex isa Expr && union!(out, filter(is_path, mutated!(Set{Symbol}(), ex)))  # `pop!(Base.a[k])`'s `Base.a`
        foreach(walk, kids(n))
    end
    walk(tree)
    return out
end

"""
A statement's names: `use`, those the file defines (only these can pick setup); `ext`, those neither the
file, Base nor Core defines; `glob`, Base's and Core's that it reads (`map`, `Base.BitInteger_types`, in
the expressions `exs`), for the ranking's stand-in (#2551): which of them Verne lacks.
"""
function put_names!(d, use, macros, file_names, exs = Any[])
    # A macro the file defines (`macro m` is `@m`) is a use, so its definition is picked as setup.
    # `Test` is the harness's, whichever `using Test` of the file binds it (test/syntax.jl's first is inside
    # a module): a program reads it through `using Test`, never through setup.
    # A path of Base's or Core's that the file changes (`Base.methodloc_callback[] = f`) is a use too.
    paths = [String(p) for x in exs for p in base_paths!(Set{Symbol}(), x) if p in file_names]
    d["use"] = sort!(unique([[String(s) for s in use if s in file_names && s !== :Test]; [x for x in macros if Symbol(x) in file_names]; paths]))
    # A macro neither the file, Base nor Test's harness defines comes from a package (`@dateformat_str`
    # from Dates): it is `ext`, so that the package's `using` comes with it.
    outside = [x for x in macros if startswith(x, "@") && !haskey(TEST_MACROS, x) && x != "@inferred" && !(Symbol(x) in file_names) && !isdefined(CLEAN, Symbol(x))]
    d["ext"] = sort!([[String(s) for s in use if (s === :Test || !(s in file_names)) && !isdefined(CLEAN, s) && !(s in KEYWORDS) && !dotted(s)]; outside])
    m = sort!([x for x in macros if !haskey(TEST_MACROS, x) && x != "@inferred"])
    isempty(m) || (d["mac"] = m)
    # Test's exports, and `Test` itself (`Test.collect_test_logs()`), come with `using Test`.
    t = [x for x in d["ext"] if x == "Test" || Base.isexported(TEST, Symbol(x))]
    isempty(t) || (d["testnames"] = t)
    # A dotted operator (`.<<`) is Base's too: a Verne that stops at it lacks it.
    g = Set{String}(String(s) for s in use if !(s in file_names) && ((isdefined(CLEAN, s) && !(s in KEYWORDS) && !(getfield(CLEAN, s) isa Module)) || dotted(s)))
    foreach(x -> qualified!(g, x), exs)
    isempty(g) || (d["glob"] = sort!(collect(g)))
end

"A dotted operator of Base's (`.+`, `.//`): broadcast syntax, not a name a package defines."
dotted(s) = (t = String(s); length(t) > 1 && t[1] == '.' && Base.isoperator(Symbol(t[2:end])) && isdefined(CLEAN, Symbol(t[2:end])))

"The names `Base.x` and `Core.x` that `x` reads (`Base.:+` too), written so."
function qualified!(out, x)
    x isa Expr || return out
    if x.head == :. && length(x.args) == 2 && x.args[1] in (:Base, :Core) && x.args[2] isa QuoteNode && x.args[2].value isa Symbol
        isdefined(getfield(Main, x.args[1]), x.args[2].value) && push!(out, "$(x.args[1]).$(x.args[2].value)")
        return out
    end
    x.head in (:quote, :inert) || foreach(y -> qualified!(out, y), x.args)
    return out
end

function read_file(root, rel)
    src = read(joinpath(root, rel), String)
    out = Dict{String,Any}("path" => rel)
    tree = try
        JS.parseall(JS.SyntaxNode, src; filename = rel)
    catch e
        out["error"] = sprint(showerror, e)[1:min(end, 300)]
        return out
    end
    try
        file_names = file_defined(tree)
        empty!(FILE_NAMES); union!(FILE_NAMES, file_names)
        empty!(TESTED); tested_functions!(TESTED, tree)
        out["body"] = [statement(c, file_names) for c in kids(tree)]
    catch e  # a form the reader doesn't know: the file is counted as unread, with why
        out["error"] = sprint(showerror, e)[1:min(end, 300)]
    end
    return out
end

let root = ARGS[1]
    for rel in ARGS[2:end]
        json(stdout, read_file(root, rel))
        println()
    end
end
