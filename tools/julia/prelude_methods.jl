# Writes crates/verne/eval/src/prelude_methods.rt and crates/verne/eval/specs/PreludeMethods.antt: the functions
# of Base and Core that the prelude (crates/verne/lower/prelude/base, #2065) defines some but not all of the
# reference Julia's methods of (#3298). A `MethodError`'s "Closest candidates" list is built from the methods
# Verne holds, so for one of these it could leave out a method the reference lists (`Base.tail(1)`:
# namedtuple.jl's `tail(::NamedTuple{names})`); the command line refuses to print such a list rather than
# print it short.
#
#   tools/shell/julia_probe.sh tools/julia/prelude_methods.jl
#
# Run it under the reference Julia (tools/reference_julia) only, and check the result in. A method is the
# prelude's when its file and line fall in a pinned block (`#@ base/FILE.jl:A-B`, `prelude.ts`). A function is
# named as Verne's function values name it: its module's full name, then its own (`Base.tail`,
# `Base.Checked.checked_add`), and a Base submodule's function by Base's name too (`Base.checked_add`).
# The functions are those of Core, Base and Base's submodules, as the reference runs a program (`julia -O1
# --startup-file=no`), so a standard library's methods count too.

include(joinpath(@__DIR__, "gen_common.jl"))
include(joinpath(@__DIR__, "base_loops.jl"))
include(joinpath(@__DIR__, "base_signatures.jl"))

const PRELUDE = [joinpath(ROOT, crate_path("lower"), "prelude", d) for d in ("base", "files")]

# Each pin: the file under base/, and its first and last lines.
pins = Tuple{String, Int, Int}[]
for d in filter(isdir, PRELUDE), f in sort(readdir(d)), l in eachline(joinpath(d, f))
    m = match(r"^#@ base/(\S+):(\d+)-(\d+)(?: signature)?$", l)
    m === nothing || push!(pins, (m[1], parse(Int, m[2]), parse(Int, m[3])))
end
# The methods of the definitions that the prelude holds of a loop's (`#@ base/FILE.jl:A-B made L in MODULE`, `base_loops.jl`): those
# whose text a block holds.
looped = Set{Method}()
let want = Dict{Tuple{String, Int, Int, String}, Set{String}}(), at = nothing, text = String[]
    close() = at === nothing || push!(get!(Set{String}, want, at), rstrip(join(text, "\n")))
    for d in filter(isdir, PRELUDE), f in sort(readdir(d)), l in [readlines(joinpath(d, f)); "#@"]
        if startswith(l, "#@")
            close()
            m = match(r"^#@ base/(\S+):(\d+)-(\d+) made \d+(?: in (\S+))?(?: signature)?$", l)
            at = m === nothing ? nothing : (String(m[1]), parse(Int, m[2]), parse(Int, m[3]), String(something(m[4], "")))
            empty!(text)
        else
            push!(text, l)
        end
    end
    close()
    for ((file, a, b, path), ts) in want
        k = 0
        for x in made(file, a, b, base_module(path))
            (x.text in ts || signature_of(x.text) in ts) && (k += 1; union!(looped, x.methods))
        end
        k >= length(ts) || error("base/$file:$a-$b: $(length(ts) - k) blocks that the reference's loop doesn't make")
    end
end
# The functions that the prelude declares without a method there (`function precision end`): one that none of its
# methods follows has all of them unheld (#4424).
declared = Set{String}()
for d in filter(isdir, PRELUDE), f in sort(readdir(d)), l in eachline(joinpath(d, f))
    m = match(r"^function (\S+) end\b", l)
    m === nothing || push!(declared, m[1])
end
isempty(pins) && error("no pins under $(join(PRELUDE, ", "))")

# Whether a method's text is in a pinned block: its file, relative to base/, and its line.
function pinned(m::Method)
    m in looped && return true
    f = string(m.file)
    any(p -> (f == p[1] || endswith(f, "/base/" * p[1])) && p[2] <= m.line <= p[3], pins)
end

# Unheld methods that answer as a held one does on every argument they take, read from both texts (#3031):
# Verne may run the held method in their place, so the table leaves them out. Each: the method's file
# (relative to base/) and line, the held method, and why they agree. An entry that names no method stops
# the generator.
agrees = [

]
agreed = Set{Tuple{String, Int}}()
function agrees_held(m::Method)
    f = string(m.file)
    for (file, line, _, _) in agrees
        if (f == file || endswith(f, "/base/" * file)) && m.line == line
            push!(agreed, (file, line))
            return true
        end
    end
    false
end

# Core, Base, and Base's submodules, each once.
mods = Module[Core]
function walk(m::Module)
    m in mods && return
    push!(mods, m)
    for n in names(m; all = true)
        isdefined(m, n) || continue
        v = getglobal(m, n)
        v isa Module && parentmodule(v) === m && v !== m && walk(v)
    end
end
walk(Base)

# Each type without parameters of which the prelude defines some constructors, and the others (#4424): a type's
# value is named as it prints, and a program's own type of that name is its own callee (`own_callee`).
ctors = Dict{Type, Vector{Method}}()
# A keyword call dispatches on `Core.kwcall`, with the function called as its second argument. Each of the prelude's
# own methods there is one function's, so a method for a function that has none of them is never beside one, and is
# left out (#2061): a call with keywords of such a function finds no method, and `kw_call` answers it or refuses it.
function kw_rows(ms)
    callee(m) = Base.unwrap_unionall(m.sig).parameters[3]
    held = Set{Any}(callee(m) for m in ms if pinned(m))
    for c in held
        # A function's own type, a closure's (`Base.var"#47#48"`), or types', which no function is among.
        c = Base.unwrap_unionall(c)
        c isa DataType && c <: Function && !isabstracttype(c) || !(c isa TypeVar) && c <: Type || error("a method of Core.kwcall for $c, no one function")
    end
    filter(m -> !pinned(m) && !(callee(m) isa DataType && callee(m) <: Function && isdefined(callee(m), :instance) && !(callee(m) in held)), ms)
end
# The methods that a call of `f`, or of `f` with parameters, may reach.
# `Union{}(a...)` (boot.jl) is a call of `Union{}` alone, which is under every type.
constructors(f) = unique!(Method[m.method for m in Base._methods_by_ftype(Tuple{(Type{S} where S<:f), Vararg{Any}}, nothing, -1, Base.get_world_counter())
    if Base.unwrap_unionall(m.method.sig).parameters[1] != Type{Union{}}])
# Whether `m` is a constructor of `f` itself, not one of every type of a kind (`(::Type{T})(x) where {T<:Real}`).
function own_ctor(m, f)
    c = Base.unwrap_unionall(m.sig).parameters[1]
    c isa TypeVar && return false
    nameof(typeof(c)) === :TypeEq || return false
    t = c.T
    t isa TypeVar && return false
    Base.unwrap_unionall(t).name === Base.unwrap_unionall(f).name
end

partial = String[]
counts = Tuple{String, Int, Int}[]
# Each partial function's names (as `partial` lists them, and bare where Base exports it, as Verne names an
# exported function's value: `==`, `getproperty`) and the methods outside every pin (#3031).
unheld = Tuple{Vector{String}, Vector{Method}}[]
seen = Set{Any}()
for m in mods, n in names(m; all = true)
    isdefined(m, n) || continue
    f = getglobal(m, n)
    # A type's constructors: Verne names a type by how it prints, not by its module, so the table can't hold
    # one. None the prelude defines constructors of is partial yet (`ArgumentError`, `Missing`); stop if one
    # becomes so.
    if f isa Type
        u = Base.unwrap_unionall(f)
        u isa Union && continue
        # An alias is its type name's (`Vector`, `AbstractVector`), whose constructors are all the instances'.
        u isa DataType && (f = u.name.wrapper)
        f in seen && continue
        push!(seen, f)
        tms = f isa UnionAll ? constructors(f) : try collect(methods(f)) catch; Method[] end
        k = count(pinned, tms)
        0 < k < length(tms) || continue
        if f isa DataType && isempty(f.parameters)
            ctors[f] = filter(m -> !pinned(m), tms)
        elseif Base.unwrap_unionall(f).name in (Array.body.body.name, Base.unwrap_unionall(GenericMemory).name, Base.unwrap_unionall(GenericMemoryRef).name)
            # `eval` refuses each call of these that isn't surely one of a constructor the prelude holds (`memory::ctor_gap`).
        elseif any(m -> pinned(m) && Base.unwrap_unionall(Base.unwrap_unionall(m.sig).parameters[1]) isa Type &&
                        own_ctor(m, f), tms)
            # Named without its parameters: `unheld` looks for `Complex` when `Complex{Int64}` is called (#2061).
            ctors[f] = filter(!pinned, tms)
        end
        continue
    end
    f isa Function || continue
    f in seen && continue
    push!(seen, f)
    # Named where it is defined, not where it is read (`Base.Checked.checked_add`, read in Base too).
    home = parentmodule(f)
    name = join([string.(fullname(home))..., string(nameof(f))], ".")
    ms = collect(methods(f))
    k = count(pinned, ms)
    k == 0 && (isempty(ms) || !(string(nameof(f)) in declared)) && continue
    # Another function of a declared name, of `Core` or a submodule (`Core.convert`, `Iterators.peek`): the prelude
    # has none of it, and the name is Base's function.
    k == 0 && home !== Base && isdefined(Base, nameof(f)) && getglobal(Base, nameof(f)) !== f && continue
    push!(counts, (name, k, length(ms)))
    k < length(ms) || continue
    push!(partial, name)
    # The prelude defines a submodule's function at Base's top (`checked.jl`'s `checked_add`), so Verne may
    # name it `Base.checked_add`: that name is listed too.
    home !== Base && home !== Core && push!(partial, "Base." * string(nameof(f)))
    aliases = unique([name, "Base." * string(nameof(f))])
    Base.isexported(Base, nameof(f)) && push!(aliases, string(nameof(f)))
    push!(unheld, (aliases, filter(m -> !pinned(m) && !agrees_held(m), f === Core.kwcall ? kw_rows(ms) : ms)))
end
for (f, ms) in ctors
    push!(partial, string(f))
    push!(unheld, (unique([string(f), string(nameof(f))]), ms))
end
# Two functions that go by one name in Verne (a submodule's, defined at Base's top, and Base's own): a call by the
# name is refused for the methods of either (#2061).
let first_of = Dict{String, Int}()
    for (i, (aliases, ms)) in enumerate(unheld), a in unique(chopprefix(a, "Base.") for a in aliases)
        j = get!(first_of, a, i)
        j == i && continue
        println("one name for two: $a ($(join(unheld[j][1], ' ')) and $(join(aliases, ' ')))")
        append!(unheld[j][2], ms)
        filter!(x -> chopprefix(x, "Base.") != a, aliases)
        "Base." * a in unheld[j][1] || push!(unheld[j][1], "Base." * a)
    end
end
filter!(u -> !isempty(u[1]), unheld)
stale = [(file, line) for (file, line, _, _) in agrees if !((file, line) in agreed)]
isempty(stale) || error("agrees: no unheld method at $stale")
sort!(unique!(partial); by = codeunits)

# The argument types an unheld method's signature takes at one position, as the names of their type names
# (`nameof`, without the module: `OneTo` for `Base.OneTo`), for Verne to look for among an argument type's
# and its supertypes' names (#3031). `nothing` for `Any`, which takes every argument; none for `Union{}`,
# which takes none. A type variable stands for its upper bound and a union for its members, and a type's
# parameters are dropped, so the names may take more arguments than the signature does, never fewer.
# `Type{X}` is `Type{?}` and `Type{H}` for each of `X`'s names `H` (#3455): Verne gives a type object `Y` the
# names `Type{H}` of `Y`'s own names and its supertypes', and `Type{?}` where it can't tell what `Y` is under (a
# kind's value, a union, an open type); `Union{}` has the name `Type{Union{}}` too. `Type{T}` with `T` free is `Type`, which Verne gives every type object.
function heads(@nospecialize(t))
    t isa TypeVar && return heads(t.ub)
    t isa UnionAll && return heads(Base.unwrap_unionall(t))
    t === Any && return nothing
    t === Union{} && return String[]
    if t isa Union
        hs = String[]
        for u in Base.uniontypes(t)
            h = heads(u)
            h === nothing && return nothing
            append!(hs, h)
        end
        return unique(hs)
    end
    # `Type{T}` is a `TypeEq` in 1.14.
    nameof(typeof(t)) === :TypeEq && return type_heads(t.T)
    t isa DataType || error("$t ($(typeof(t))): no type name")
    t.name === Type.body.name && return type_heads(t.parameters[1])
    # A function's own type: Verne names it `typeof(max)`, or `typeof(Base.tail)`, of which a head is what stands after the
    # last dot (`Unheld.head_of`).
    if t <: Function && Base.issingletontype(t)
        f = string(nameof(t.instance))
        return ["typeof($f)", "$f)"]
    end
    n = string(t.name.name)
    n in VERNE_TYPES || return String[]
    k = t.name in LED ? findfirst(p -> p isa Type || p isa TypeVar, t.parameters) : nothing
    p = k === nothing ? nothing : t.parameters[k]
    (p isa DataType && p.name !== Type.body.name) || return [n]
    string(p.name.name) in VERNE_TYPES || return String[]
    return ["$n{$(p.name.name)}", "$n{?}"]
end

# The type names whose first parameter that is a type a cell keeps, by that type's own name (#2061): `AbstractArray{Bool}` takes no
# `Vector{Int64}`. Verne gives an argument the same name for each of its supertypes, and `AbstractArray{?}` where that parameter has no
# name (a union, an open type).
const LED = [Base.unwrap_unionall(t).name for t in (AbstractArray, DenseArray, Array, GenericMemory, GenericMemoryRef)]

# The names of the types that Verne has (#4424): `types`' tables of declarations and type names, the names written in its
# sources as bytes (the types of the values that `eval` makes itself), and the prelude's `struct`s and abstract types. No
# value of Verne's has any other type of Base's, so a method that asks for one takes no call: without this, a program's
# own `struct Count` would be taken for `Base.Iterators.Count`.
const VERNE_TYPES = let names = Set(["Any", "Type", "Tuple", "Union", "Vararg"])
    src = crate_path("types")
    text = read(joinpath(ROOT, src, "src", "builtins.rt"), String)
    table(n) = [parse(Int, x) for x in split(match(Regex("pub const $n: \\[u(?:8|32); [0-9A-Z_]+\\] = \\[([0-9, \n]*)\\]"), text)[1], ','; keepempty = false) if !isempty(strip(x))]
    for (p, q) in (("NAMES", "NAME"), ("TYPENAME_NAMES", "TYPENAME"))
        bytes = table(p)
        for (a, k) in zip(table(q * "_STARTS"), table(q * "_LENS"))
            push!(names, String(split(split(String(UInt8.(bytes[a+1:a+k])), '{')[1], '.')[end]))
        end
    end
    for c in ("base", "types", "dispatch", "eval", "lower"), (d, _, fs) in walkdir(joinpath(ROOT, crate_path(c), "src")), f in fs
        endswith(f, ".rt") || continue
        for m in eachmatch(r"b\"(?:[A-Za-z]+\.)*([A-Za-z_]\w*)(?:\{[^\"]*)?\"", read(joinpath(d, f), String))
            push!(names, m[1])
        end
    end
    for d in PRELUDE, f in (isdir(d) ? readdir(d) : String[]), l in eachline(joinpath(d, f))
        m = match(r"\b(?:struct|abstract type|primitive type)\s+(\w+)", l)
        m === nothing || push!(names, m[1])
    end
    names
end

# A `Type{X}` position's names (`heads`).
function type_heads(@nospecialize(x))
    h = heads(x)
    h === nothing && return ["Type"]
    # A type that Verne lacks: no type object of Verne's is under it but `Union{}`'s, which `Type{X}` of the type alone doesn't take.
    isempty(h) && return x isa DataType && isempty(x.parameters) ? String[] : ["Type{Union{}}"]
    return unique(["Type{?}"; ["Type{$n}" for n in h]])
end

# Whether a position's type is exactly what its cell names (#3031): `Any`; a type written bare, with every
# instance (`AbstractString`, `Tuple`, `Type`, not `AbstractArray{T}`), that Base or Core binds by that name, so
# that a type Verne declares with that name is it; or a union of those. Verne may then take a method whose
# argument type is under one of the names as more specific there. A type variable (`T` in `(T, T) where T`)
# never is.
function exact(@nospecialize(t))
    t === Any && return true
    t isa Union && return all(exact, Base.uniontypes(t))
    t isa TypeVar && return false
    # `Type{X}` is exact for a declared type `X` (#2061): a chosen method's argument type has that name only where it is `Type{X}`.
    if nameof(typeof(t)) === :TypeEq
        x = t.T
        return x isa DataType && x !== Any && isempty(x.parameters) && exact(x)
    end
    u = Base.unwrap_unionall(t)
    u isa DataType || return false
    u.name.wrapper === t || return false
    n = u.name.name
    return any(m -> isdefined(m, n) && getglobal(m, n) === t, (Core, Base))
end

# Each partial function's unheld methods: the cells of their positions after the callee's, a cell `nothing`
# for `Any`. A method one of whose positions takes nothing is left out, since no call reaches it, and a
# `Vararg` at the end of a signature stops the generator: the table holds a fixed number of arguments.
const VARARG = 256
# One more such number, for a `Vararg` that takes anything (#2061).
const VARARG_ANY = 512
fn_names = String[]
fn_bare = Int[]
twice = String[]
fn_spans = Tuple{Int, Int}[]
m_arity = Int[]
m_cell = Int[]
cells = Union{Nothing, Vector{String}}[]
c_exact = Int[]
rows = Dict{Any, Int}()
for (aliases, ms) in sort(unheld; by = u -> codeunits(u[1][1]))
    first_m = length(m_arity)
    seen_here = Set{Any}()
    for m in ms
        ps = Any[Base.unwrap_unionall(m.sig).parameters[2:end]...]
        # A `Vararg` at the end is no cell: its method's arity is VARARG and how many positions stand before it
        # (#4424). One that takes none of a type is left out as the others are, but for the call without any.
        va = !isempty(ps) && ps[end] isa Core.TypeofVararg
        rest = va ? pop!(ps) : nothing
        free = va && (!isdefined(rest, :T) || rest.T === Any)
        hs = [heads(p) for p in ps]
        any(h -> h !== nothing && isempty(h), hs) && continue
        length(hs) < VARARG || error("$m: too many arguments")
        # Two methods whose cells are the same are one here, and rows of the same cells stand once.
        row = Any[(h === nothing ? nothing : sort(h), exact(p) ? 1 : 0) for (h, p) in zip(hs, ps)]
        arity = free ? VARARG_ANY + length(hs) : va ? VARARG + length(hs) : length(hs)
        (arity, row) in seen_here && continue
        push!(seen_here, (arity, row))
        push!(m_arity, arity)
        push!(m_cell, get!(rows, row) do
            at = length(cells)
            append!(cells, first.(row))
            append!(c_exact, last.(row))
            at
        end)
    end
    # A name stands once, without its `Base.`, and `fn_bare` says whether it names the function without it too (#2061).
    for a in unique(chopprefix(a, "Base.") for a in aliases)
        a in fn_names && push!(twice, a)
        push!(fn_names, a)
        push!(fn_bare, a in aliases ? 1 : 0)
        push!(fn_spans, (first_m, length(m_arity)))
    end
end
isempty(twice) || error("each the name of two partial functions: $(join(twice, ' '))")
head_names = sort(unique(reduce(vcat, [c for c in cells if c !== nothing]; init = String[])); by = codeunits)
head_index = Dict(h => i - 1 for (i, h) in enumerate(head_names))
c_from = Int[]
c_heads = Int[]
for c in cells
    push!(c_from, length(c_heads))
    c === nothing || append!(c_heads, [head_index[h] for h in c])
end
push!(c_from, length(c_heads))

const LENS = [ncodeunits(n) for n in partial]
const BYTES = isempty(partial) ? UInt8[] : reduce(vcat, [collect(codeunits(n)) for n in partial])
length(BYTES) <= 10000 || error("$(length(BYTES)) bytes: split BYTES, since `types` holds arrays of up to 10000")
all(<(256), LENS) || error("a name past 255 bytes")

function numbers(io, xs)
    for (i, v) in enumerate(xs)
        print(io, i % 16 == 1 ? "\n    " : " ", v, ",")
    end
    println(io)
end

code = IOBuffer()
println(code, """
//! The functions of Base and Core that the prelude defines some but not all of Julia $(VERSION)'s methods of
//! (#3298): $(join(partial, ", ")).
//!
//! A `MethodError`'s closest candidates are the methods Verne holds, so for one of these the list could leave
//! out a method Julia lists; the command line refuses to print it. Generated by tools/julia/prelude_methods.jl
//! from the prelude's pins and Julia's own `methods`: don't edit it by hand. The names are in byte order:
//! `PARTIAL_LENS` has each one's length, and `PARTIAL_BYTES` their bytes run together.

ghost { use Rattle.eval.specs.PreludeMethods as spec };

/// Whether the prelude holds only some of the reference's methods of the function named `n`
/// (`spec.is_partial`).
pub fn is_partial(n: &[u8]) -> bool
    ensures { result ≡ spec.is_partial n.now }
{
    crate::base_names::in_flat(n, &PARTIAL_LENS, &PARTIAL_BYTES)
}
""")
print(code, "/// Each name's length.\npub const PARTIAL_LENS: [u8; $(length(LENS))] = [")
numbers(code, LENS)
println(code, "];\n")
print(code, "/// The names' bytes, run together.\npub const PARTIAL_BYTES: [u8; $(length(BYTES))] = [")
numbers(code, BYTES)
println(code, "];")

# The unheld methods' table (#3031), as `unheld.rt` reads it.
function table(name, doc, xs, ty = "u32")
    println(code)
    print(code, "/// ", doc, "\npub const ", name, ": [", ty, "; ", length(xs), "] = [")
    numbers(code, xs)
    println(code, "];")
end
flat(ns) = isempty(ns) ? Int[] : reduce(vcat, [collect(Int, codeunits(n)) for n in ns])
big = [(n, length(xs)) for (n, xs) in (("FN_BYTES", flat(fn_names)), ("HEAD_BYTES", flat(head_names)), ("M_ARITY", m_arity),
        ("M_CELL", m_cell), ("C_FROM", c_from), ("C_HEADS", c_heads)) if length(xs) > 10000]
isempty(big) || error("past the 10000 entries that `types` holds: $big")
all(n -> ncodeunits(n) < 256, [fn_names; head_names]) || error("a name past 255 bytes")
table("FN_LENS", "Each partial function's names' lengths (#3031), without a `Base.` before them.", ncodeunits.(fn_names), "u8")
table("FN_BYTES", "Those names' bytes, run together.", flat(fn_names), "u8")
table("FN_BARE", "Whether each name also names its function without `Base.` before it (#2061), as an export does.", fn_bare)
table("FN_FIRST", "Each name's first unheld method.", first.(fn_spans))
table("FN_END", "Each name's methods' end: its methods are `FN_FIRST[i]..FN_END[i]`.", last.(fn_spans))
table("M_ARITY", "Each unheld method's number of arguments after the callee.", m_arity)
table("M_CELL", "Each unheld method's first cell: its argument `p`'s is `M_CELL[m] + p`.", m_cell)
table("C_FROM", "Each cell's first head in `C_HEADS`, and past the last cell their end: a cell with none takes any argument.", c_from)
table("C_EXACT", "Whether each cell is exact: the types it names, with all their instances, `Any` for none.", c_exact, "u8")
table("C_HEADS", "The cells' heads, by their place in `HEAD_LENS`.", c_heads)
table("HEAD_LENS", "The type names the cells name, each once, in byte order: their lengths.", ncodeunits.(head_names), "u8")
table("HEAD_BYTES", "Their bytes, run together.", flat(head_names), "u8")

spec = """
-- The functions of Base and Core that the prelude defines some but not all of Julia $(VERSION)'s methods of
-- (#3298). The table is `PARTIAL_LENS` and `PARTIAL_BYTES` in src/prelude_methods.rt, generated by
-- tools/julia/prelude_methods.jl: each name's length, and the names' bytes run together.
from std.Bool use Bool
from std.List use List
from Prim.Native.Nat use ℕ
from Rattle.eval.specs.BaseNames use in_flat
from Rattle.eval.types use prelude_methods-PARTIAL_LENS, prelude_methods-PARTIAL_BYTES

-- Whether the prelude holds only some of the reference's methods of the function named `n`.
unfoldable pub is_partial : List ℕ → Bool
is_partial n = in_flat n prelude_methods-PARTIAL_LENS prelude_methods-PARTIAL_BYTES
"""

write(joinpath(ROOT, crate_path("eval"), "src", "prelude_methods.rt"), take!(code))
write(joinpath(ROOT, crate_path("eval"), "specs", "PreludeMethods.antt"), spec)
"--print" in ARGS && foreach(c -> println(c[1], "\t", c[2], "/", c[3]), counts)
println("$(length(m_arity)) unheld methods, $(length(cells)) cells, $(length(head_names)) type names")
println("$(length(counts)) functions with methods in the prelude, $(length(partial)) of them partial")
