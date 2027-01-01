# Writes what one call runs in Julia 1.14.0-rc1 as an `Image` on the shapes of src/State.antt, for a checker to run.
#
#     JULIA="julia -O1 --startup-file=no --threads=1,0 -C x86-64"      # 1.14.0-rc1, and no other version. The processor that the definition describes
#     $JULIA tools/export.jl tools/programs/sum.jl    'f(10)' SumImage
#     $JULIA tools/export.jl tools/programs/push.jl   'p(40)' PushImage
#     $JULIA tools/export.jl tools/programs/length.jl 'l()'   LengthImage
#     $JULIA tools/export.jl tools/programs/task.jl   'k()'   TaskImage
#     $JULIA tools/export.jl tools/programs/splat.jl  'q()'   SplatImage
#
# Many small programs at once, to compare a checker's answers with rc1's: PROGRAMS.jl defines functions of no argument, called t and a number.
#
#     $JULIA tools/export.jl --batch PROGRAMS.jl OUTDIR      # writes OUTDIR/ProgramsImage.antt
#     $JULIA tools/export.jl --batch PROGRAM.jl OUTDIR --isolated    # one test, one discovery, a fresh Julia for its answer
#
# It has one `image` for all of them. `calls` lists each function with rc1's answer, and `throws` each function that throws, with the exception's
# type. What can't be written is left out, and named in a comment and on standard output.
#
# The toy kernel in tools/toy.jl runs each call, and tells which methods ran. All else is asked of rc1 itself.
# tools/readback.jl reads an image back, and compares it with rc1.
module Export

const HERE = @__DIR__
const DRIVER_HOST = parentmodule(@__MODULE__)
const ENTRY = DRIVER_HOST === Main ? (@__FILE__) : joinpath(HERE, "script.jl")
VERSION in (v"1.14.0-rc1", v"1.14.0-rc2") || error("expected Julia 1.14.0-rc1 or rc2")
include("toy.jl")
const K = Toy

"What the shapes have no place for. A binding with such a value is left out; anywhere else it ends the export."
struct NoPlace <: Exception
    what::String
end
Base.showerror(io::IO, e::NoPlace) = print(io, "the shapes have no place for ", e.what)
no_place(what...) = throw(NoPlace(string(what...)))

# ---- Terms

"A constructor and its arguments: terms, lists of them, numbers, or texts that are written as they stand."
struct App
    head::String
    args::Vector{Any}
end
app(head, args...) = App(head, Any[args...])

"A term with a name. It's written once, under that name, if `always` or if it occurs twice. Else it's written out where it stands."
mutable struct Named
    name::String
    type::String
    term::Any
    always::Bool
    note::String
    times::Int
end
Named(name, type, term, always, note = "") = Named(name, type, term, always, note, 0)

# The file is written twice: the first time only to count, and to put what others mention before them.
const COUNTING = Ref(true)
const NAMED = Named[]
stands(x::Named) = x.always || x.times > 1

whole(x::Union{Integer,String}) = string(x)
whole(x::App) = join(String[x.head; String[part(y) for y in x.args]], " ")
whole(x::Tuple) = "(" * join(map(whole, x), ", ") * ")"
whole(x::Vector) = isempty(x) ? "[]" : string("[ ", join(String[whole(y) for y in x], ", "), " ]")
function whole(x::Named)
    COUNTING[] || return stands(x) ? x.name : whole(x.term)
    x.times += 1
    x.times == 1 && (whole(x.term); push!(NAMED, x))
    x.name
end
part(x) = whole(x)
part(x::App) = isempty(x.args) ? x.head : string("(", whole(x), ")")
part(x::Named) = COUNTING[] || stands(x) ? whole(x) : part(x.term)

# ---- Names. In AnTT a name is any run of characters but spaces and ( ) { } . ; , @ " « »

"The constructors of a type that is declared in src/FILE.antt."
function constructors(file, type)
    lines = readlines(joinpath(HERE, "..", "src", file * ".antt"))
    first = findfirst(l -> occursin(Regex("^ *pub data $type "), l), lines)
    first === nothing && error("src/", file, ".antt declares no ", type)
    margin = length(match(r"^ *", lines[first]).match) + 2
    own = Iterators.takewhile(l -> startswith(l, " "^margin), lines[first+1:end])
    [String(m[1]) for m in (match(r"^ *(\S+) : ", l) for l in own) if m !== nothing]
end
const BUILTINS = constructors("Names", "Builtin")
const FOREIGN = constructors("Names", "Foreign")

const MODULE_OF = Dict{String,String}()     # each name that an image may bring in, and where it's from
for (from, names) in [
        "julia.State" => ["Cell"; "Text"; "Ty"; "Val"; "Var"; [constructors("State", T) for T in
            ("Ref", "Ty", "Var", "Val", "Place", "Vals", "Arg", "Rhs", "Stmt", "Kind", "Meaning", "Event")]...],
        "julia.Names" => ["Builtin", "Foreign"], "std.Option" => ["none", "some"], "std.Bool" => ["false", "true"]]
    foreach(n -> MODULE_OF[n] = from, names)
end
const OURS = split("S List ℕ image callee arguments calls throws objects declarations modules events a_function a_builtin")
const RESERVED = split("data record deriving module where use mod pub package open as unfoldable abbrev axiom unfold unfolding ruleset mutual infix infixl
    infixr elim let in do λ Type 𝕀 𝔽 coe fcoe tcoe hcom com")
const TAKEN = Set{String}([collect(keys(MODULE_OF)); OURS; RESERVED])

function free_name(wanted)
    occursin(r"^(--|\?)", wanted) && (wanted = "_" * wanted)        # it would begin a comment, or be a hole
    name, n = wanted, 1
    while name in TAKEN
        name = string(wanted, "~", n += 1)
    end
    push!(TAKEN, name)
    name
end
const SPELLED = Dict('{' => '⟨', '}' => '⟩', '(' => '⟨', ')' => '⟩', '.' => '·', ',' => '‚', ';' => '⁏', '@' => '＠', '"' => '″',
    '«' => '‹', '»' => '›', '⦃' => '⟪', '⦄' => '⟫', '◌' => '○', ' ' => '_')
spelled(s) = join(isprint(c) ? get(SPELLED, c, c) : '␦' for c in s)
plainly(x) = replace(string(x), "Core." => "", "Base." => "", '\n' => ' ')     # for comments, and to make names from

const TEXTS = Dict{String,Named}()
text(s) = get!(TEXTS, String(s)) do
    Named(free_name(string("'", spelled(String(s)), "'")), "Text", Any[Int(b) for b in codeunits(String(s))], true)
end

# ---- What has a number: declarations, modules, and names of objects (`start 0` is the main task)

const DECLARED = Core.TypeName[]
const NUMBER = IdDict{Core.TypeName,Int}()
number(tn::Core.TypeName) = get!(() -> (push!(DECLARED, tn); length(DECLARED) - 1), NUMBER, tn)

const MODULES = Module[Core, Base, Main]
# A reference in a later lowering can name a module created at run time.
# Delay its number until the last pass, when all initial modules are known.
struct LaterModule
    index::Int
end
whole(m::LaterModule) = string(length(MODULES) + m.index)
Base.print(io::IO, m::LaterModule) = print(io, whole(m))
function home(m::Module)
    i = findfirst(==(m), K.BARE)
    i === nothing || return LaterModule(i - 1)
    n = findfirst(==(m), MODULES)
    n === nothing || return n - 1
    push!(MODULES, m)
    n = length(MODULES) - 1
    home(parentmodule(m))
    n
end

const STARTS = Ref(0)
next_start() = STARTS[] += 1

struct Object
    start::Int
    at::Int
    bytes::Int
    type::Any
    cells::Vector{Any}
    note::String
end
const OBJECTS = Object[]
const ROOM = Ref(4294967296)        # the next address
function object(T, bytes, note)
    push!(OBJECTS, Object(next_start(), ROOM[], bytes, ty(T), Any[], note))
    ROOM[] += 16 + cld(bytes, 16) * 16      # a header of 16 bytes stands before each
    OBJECTS[end]
end

# ---- Types

const VARS = IdDict{TypeVar,Named}()
function tyvar(v::TypeVar)
    haskey(VARS, v) && return VARS[v]
    n = next_start()
    VARS[v] = Named(free_name(string(spelled(String(v.name)), "#", n)), "Var", app("tvar", app("start", n), text(v.name), ty(v.lb), ty(v.ub)), true)
end

"The variables that no `where` in `x` binds. Optionally collect all binders in order too."
function open_vars(@nospecialize(x), bound = (), found = TypeVar[], binders = nothing)
    if x isa TypeVar
        x in bound || x in found || push!(found, x)
    elseif x isa UnionAll
        binders === nothing || push!(binders, x.var)
        foreach(y -> open_vars(y, bound, found, binders), (x.var.lb, x.var.ub))
        open_vars(x.body, (bound..., x.var), found, binders)
    elseif x isa DataType
        foreach(y -> open_vars(y, bound, found, binders), x.parameters)
    elseif x isa Union{Union,Core.TypeEq,Core.TypeEgal,Core.TypeofVararg}
        foreach(i -> isdefined(x, i) && open_vars(getfield(x, i), bound, found, binders), 1:nfields(x))
    end
    found
end

# What `Base` itself calls a long union: `BitInteger`, say
const UNIONS = IdDict{Any,String}()
for name in sort!(names(Base; all = true); by = n -> (length(String(n)), n), rev = true)
    isdefinedglobal(Base, name) && isconst(Base, name) || continue
    T = getglobal(Base, name)
    T isa Union && (UNIONS[T] = String(name))
end

const PARAMETRIC = IdDict{Core.TypeName,Named}()
const TYPES = IdDict{Any,Named}()
function ty(@nospecialize(T))
    T === Union{} && return app("bottom")
    T isa TypeVar && return app("var", tyvar(T))
    simple = T isa DataType && isempty(T.parameters) && T !== Tuple{}
    # Equal types under === may expose different variables through .var.
    # An IdDict compares the TypeVars in this tuple by object identity.
    if simple
        key, free = T, ()
    else
        binders = TypeVar[]
        free = open_vars(T, (), TypeVar[], binders)
        key = isempty(binders) ? T : (T, Tuple(binders))
    end
    haskey(TYPES, key) && return TYPES[key]
    term = if simple
        app("named", number(T.name), app("empty"))
    elseif T isa DataType
        n = number(T.name)
        name = get!(() -> Named(free_name(string(spelled(String(T.name.name)), "′")), "ℕ", n, true), PARAMETRIC, T.name)
        app("named", name, vals(T.parameters))
    elseif T isa Union
        app("union", ty(T.a), ty(T.b))
    elseif T isa UnionAll
        app("every", tyvar(T.var), ty(T.body))
    elseif T isa Core.TypeEq
        app("type", val(T.T))
    elseif T isa Core.TypeEgal
        app("only", val(T.T))
    elseif T isa Core.TypeofVararg
        isdefined(T, :N) ? app("varargs", ty(T.T), val(T.N)) : app("vararg", ty(T.T))
    else
        no_place("the type ", T)
    end
    said = T === Type ? "Type{_}" : plainly(T)
    marks = [string("#", tyvar(v).term.args[1].args[1]) for v in free]
    name, whole_name = map(s -> string(spelled(replace(s, ", " => ",")), marks...), (said, string(T)))
    name in TAKEN && (name = whole_name)
    short = haskey(UNIONS, T) ? UNIONS[T] : length(name) > 60 ? string(first(name, 50), "…") : name
    TYPES[key] = Named(free_name(short), "Ty", term, simple, short == name ? "" : said)
end

# ---- Values

vals(xs) = foldr((x, rest) -> app("more", val(x), rest), collect(Any, xs); init = app("empty"))
fields(@nospecialize(x)) =
    foldr((i, rest) -> isdefined(x, i) ? app("more", val(getfield(x, i)), rest) : app("gap", rest), 1:nfields(x); init = app("empty"))

const BYTES = Dict{UInt8,Named}()
byte(b) = get!(() -> Named(free_name(string("byte", Int(b))), "Cell", app("some", app("bits", ty(UInt8), Int(b))), true), BYTES, b)

# A table that was filled when `Base` was built is laid out by rc1's `hash`. For what hashes by its identity, such as a type or a function, the
# definition's own numbers differ (DECISIONS.md), and it would look in the wrong place.
"Does this hash to the same number here as in rc1?"
same_hash(@nospecialize(k)) = k isa Union{Symbol,String,SubString{String},Char,Bool,Base.BitInteger,Float16,Float32,Float64} ||
    k isa Union{Tuple,Pair} && all(i -> same_hash(getfield(k, i)), 1:nfields(k))

"Has this the same identity here as in rc1? An `IdDict` looks by that, and not by `hash`. A number's isn't the same: `objectid(1)` is made with its type's, which is our own."
same_identity(@nospecialize(k)) = k isa Union{Symbol,String}

pairs_in(ht) = [i for i in 1:2:length(ht)-1 if isassigned(ht, i) && isassigned(ht, i + 1)]
const FEW = 16      # so many pairs a search goes through, wherever it begins (Prelude.jl, `longest_probe`), if it meets no gap
fits_any_hash(ht) = all(i -> same_identity(ht[i]), pairs_in(ht)) || length(pairs_in(ht)) <= FEW

"The table of an `IdDict` as it's written: if the numbers differ, a small one without a gap. What isn't used looks like something deleted."
function without_gaps(ht)
    places = pairs_in(ht)
    all(i -> same_identity(ht[i]), places) && return ht
    t = Memory{Any}(undef, 2FEW)
    for k in 1:FEW
        k > length(places) ? (t[2k-1] = nothing) : (t[2k-1] = ht[places[k]]; t[2k] = ht[places[k]+1])
    end
    t
end

const HELD = Dict{Ptr{Cvoid},Tuple{Object,Any}}()       # by where they lie in this process, and kept, so that they stay there

# A pointer that PCRE2 gave means nothing in an image. A compiled pattern becomes an object with its text and options, from which the
# definition compiles it again (src/PCRE.antt). A match context becomes an object without cells.
function pcre_handle(p, re = nothing)
    p == C_NULL && return val(p)
    h = object(Union{}, 0, re === nothing ? "a match context of PCRE2" : "a pattern of PCRE2")
    re === nothing || push!(h.cells, app("some", app("sym", text(re.pattern))), app("some", val(re.compile_options)))
    app("ptr", ty(typeof(p)), app("inside", app("start", h.start)), 0)
end
match_contexts(@nospecialize(x)) = x isa GenericMemory && x === Base.PCRE.THREAD_MATCH_CONTEXTS.ref.mem

"The object for a String, a Memory, or another mutable thing. Each is made once. Two equal texts are two objects, if they are two in rc1."
function held(@nospecialize(x))
    at = ccall(:jl_value_ptr, Ptr{Cvoid}, (Any,), x)
    haskey(HELD, at) && return HELD[at][1]
    T = typeof(x)
    o = object(T, x isa String ? sizeof(x) + 1 : x isa GenericMemory ? sizeof(x) : sizeof(T), x isa String ? repr(x) : summary(x))
    HELD[at] = (o, x)       # before its cells, which may lead back to it
    cell(there, i, f) = push!(o.cells, there(x, i) ? app("some", val(f(x, i))) : app("none"))
    if x isa String
        append!(o.cells, map(byte, codeunits(x)), [byte(0x00)])
    elseif x isa Regex
        foreach(i -> cell(isdefined, i, getfield), 1:3)
        push!(o.cells, app("some", pcre_handle(x.regex, x)))
    elseif match_contexts(x)
        foreach(p -> push!(o.cells, app("some", pcre_handle(p))), x)
    elseif x isa GenericMemory
        foreach(i -> cell(isassigned, i, getindex), eachindex(x))
    else
        part(x, i) = x isa IdDict && fieldname(T, i) === :ht ? without_gaps(x.ht) : getfield(x, i)
        foreach(i -> cell(isdefined, i, part), 1:nfields(x))
    end
    o
end

const UNSIGNED = Dict(1 => UInt8, 2 => UInt16, 4 => UInt32, 8 => UInt64, 16 => UInt128)

function val(@nospecialize(x))
    x === Vararg && return app("typ", ty(Vararg{Any}))      # as TypeRows.antt has it, though rc1 tells the two apart
    x isa Union{Type,TypeVar,Core.TypeofVararg} && return app("typ", ty(x))
    x isa Symbol && return app("sym", text(x))
    x isa Module && return app("def", ty(Module), home(x))
    x isa GlobalRef && return app("struct", ty(GlobalRef), app("more", val(x.mod), app("more", val(x.name), app("gap", app("empty")))))   # without its binding
    x isa Core.TypeName && return app("def", ty(Core.TypeName), number(x))
    T = typeof(x)
    x isa GenericMemoryRef && return app("item", ty(T), app("start", held(x.mem).start), Core.memoryrefoffset(x) - 1)
    if x isa Ptr || x isa Cstring || x isa Cwstring
        UInt(Ptr{Cvoid}(x)) == 0 || no_place("a pointer into this process")
        return app("ptr", ty(T), app("nowhere"), 0)
    end
    isprimitivetype(T) && return app("bits", ty(T), reinterpret(UNSIGNED[sizeof(T)], x))
    x isa Core.SimpleVector && return app("struct", ty(T), vals(x))
    if ismutabletype(T)
        writable(x) || no_place("an object of type ", T)
        return app("ref", ty(T), app("start", held(x).start))
    end
    app("struct", ty(T), fields(x))
end

"A type whose values are plain bits, and no pointers."
numbers(@nospecialize(T)) = isbitstype(T) && (isprimitivetype(T) ? !(T <: Ptr) && haskey(UNSIGNED, sizeof(T)) : all(numbers, fieldtypes(T)))

"""
Is there a place for this value? It has to be asked first, since `val` makes objects and declarations on its way. There's none for a pointer into
this process, for the runtime's own objects (a method, a task, a binding), for what leads to over 10,000 objects or to a large one, and for a table that
the definition couldn't search.
"""
function writable(@nospecialize(x), seen = Base.IdSet{Any}())
    x isa Union{Type,TypeVar,Core.TypeofVararg,GlobalRef,Symbol,Module,Core.TypeName,String} && return true
    x isa Ptr && return x == C_NULL
    x isa Core.SimpleVector && return all(y -> writable(y, seen), x)
    T = typeof(x)
    isprimitivetype(T) && return haskey(UNSIGNED, sizeof(T))
    x isa GenericMemoryRef && return writable(x.mem, seen)
    if ismutabletype(T)
        x in seen && return true
        length(push!(seen, x)) > 10_000 && return false
        (x isa Regex || match_contexts(x)) && return true
        x isa GenericMemory && return length(x) <= 10_000 && (numbers(eltype(x)) || all(i -> !isassigned(x, i) || writable(x[i], seen), eachindex(x)))
        T.name.module === Core && !(x isa Union{Array,Expr,Core.Box,Core.CodeInfo}) && return false
        x isa IdDict && !fits_any_hash(x.ht) && return false
        x isa Dict && !all(same_hash, keys(x)) && return false
    end
    all(i -> !isdefined(x, i) || writable(getfield(x, i), seen), 1:nfields(x))
end

# ---- Declarations

function builtin_name(f::Core.Builtin)
    s = String(nameof(f))
    s = s == "===" ? "egal" : s == "<:" ? "subtype" : replace(s, r"!$" => "")
    s in BUILTINS || no_place("the builtin ", s)
    "Builtin." * s
end

const KNOWN = readlines(joinpath(HERE, "known.txt"))
# Their fields are the runtime's own business. One whose type mentions a declaration outside of known.txt is written `Any`.
const RUNTIMES_OWN = [DataType, Core.TypeName, Method, Core.CodeInfo, Task, Module, Core.Binding, Core.BindingPartition, Core.MethodInstance]

function all_known(@nospecialize(T))
    T isa DataType && return get(NUMBER, T.name, length(KNOWN)) < length(KNOWN) && all(all_known, T.parameters)
    T isa Union ? all_known(T.a) && all_known(T.b) : T isa UnionAll ? all_known(T.body) : true
end

struct Declaration
    term::Any       # its text, if it's a function's type; else its fields
    note::String
end

"The declaration of a type, with its fields or without."
function declare(tn::Core.TypeName; with_fields = true)
    d = Base.unwrap_unionall(tn.wrapper)::DataType
    said = plainly(tn.wrapper)
    if d <: Function && isdefined(d, :instance) && isempty(d.parameters) && (d.super === Function || d.super === Core.Builtin)
        f = d.instance
        return Declaration(f isa Core.Builtin ? app("a_builtin", text(tn.name), home(tn.module), builtin_name(f)) :
            app("a_function", text(tn.name), home(tn.module)), said)
    end
    n = with_fields ? length(tn.names) : 0
    given = max(0, n - tn.n_uninitialized)
    numbers(ok) = Any[i - 1 for i in 1:n if ok(d, i)]
    types, hidden = collect(Any, d.types)[1:n], Symbol[]
    if d in RUNTIMES_OWN
        for i in 1:n
            all_known(types[i]) || (types[i] = Any; push!(hidden, tn.names[i]))
        end
    end
    # the third flag is C's `mayinlinealloc`: unset for a struct that contains itself, and for a few of the runtime's own, such as Union
    kind = isabstracttype(d) ? app("abstract") : isprimitivetype(d) ? app("primitive", Core.bitsizeof(d)) :
        app(ismutabletype(d) ? "mutable" : tn.flags & 0x04 == 0 ? "boxed" : "plain", given)
    Declaration([
        "name" => text(tn.name), "home" => home(tn.module),
        "params" => d === Tuple ? Any[] : Any[tyvar(v) for v in d.parameters], "super" => app("some", ty(d.super)),
        "fields" => Any[text(x) for x in tn.names[1:n]], "types" => Any[ty(T) for T in types],
        "consts" => ismutabletype(d) ? numbers(isconst) : Any[], "atomics" => numbers(Base.isfieldatomic), "kind" => kind, "builtin" => "none",
    ], isempty(hidden) ? said : string(said, "; `Any` stands for the type of ", join(hidden, ", ")))
end

# ---- Code

"Does a library come with rc1? The names in those are enough to tell them apart, so ours need no library."
from_rc1(l) = (l isa QuoteNode && (l = l.value); !(l isa Union{Symbol,String}) ||
    any(p -> startswith(String(l), p), ("libjulia", "libgmp", "libmpfr", "libpcre2", "libopenlibm", "libutf8proc", "libc", "libm")))

"A C function or a C global, as a pointer."
function c_pointer(@nospecialize(x))
    foreign = x isa Expr && x.head === :tuple && length(x.args) == 2 && !from_rc1(x.args[2]) ? string(" of ", x.args[2]) : ""
    x isa Expr && x.head === :tuple && (x = x.args[1])
    x isa QuoteNode && (x = x.value)
    x isa Union{Symbol,String} || return arg(x)
    name = replace(String(x), '.' => '_') * foreign
    app("lit", app("ptr", ty(Ptr{Nothing}), app("entry", name in FOREIGN ? "Foreign." * name : app("Foreign.other", text(String(x) * foreign))), 0))
end

function arg(@nospecialize(x))
    x isa Core.SlotNumber && return app("slot", x.id)
    x isa Core.SSAValue && return app("ssa", x.id)
    x isa GlobalRef && return app("global", home(x.mod), text(x.name))
    x isa QuoteNode && return app("lit", val(x.value))
    x isa Expr && x.head === :static_parameter && return app("static", x.args[1])
    x isa Union{Expr,Core.Argument} && no_place("the operand ", x)
    app("lit", val(x))
end
args(xs) = Any[arg(x) for x in xs]

function rhs(@nospecialize(x))
    x isa Expr || return app("arg", arg(x))
    h, a = x.head, x.args
    h === :call && return app("call", args(a))
    h === :new && return app("new", args(a))
    h === :splatnew && return app("splatnew", args(a)...)
    if h === :foreigncall
        types = a[3]::Core.SimpleVector
        return app("ccall", c_pointer(a[1]), ty(a[2]), Any[ty(T) for T in types], args(a[6:5+length(types)]))
    end
    h === :foreignglobal && return app("arg", c_pointer(a[1]))
    h === :cfunction && return app("cfunction", args(a))
    h === :isdefined && length(a) == 1 && return app("isdefined", arg(a[1]))
    h === :the_exception && return app("the_exception")
    h === :copyast && return app("copyast", arg(a[1]))
    h === :boundscheck && return app("boundscheck")
    h === :gc_preserve_begin && return app("preserve", args(a))
    h === :static_parameter && return app("arg", arg(x))
    no_place("the expression ", x)
end

const NO_MEANING = (:meta, :inbounds, :loopinfo, :gc_preserve_end, :aliasscope, :popaliasscope)

function stmt(@nospecialize(s), used::Bool)
    s === nothing && return used ? app("eval", app("arg", arg(s))) : app("skip")
    s isa Core.GotoNode && return app("goto", s.label)
    s isa Core.GotoIfNot && return app("gotoifnot", arg(s.cond), s.dest)
    s isa Core.EnterNode && return app("enter", s.catch_dest, isdefined(s, :scope) ? app("some", arg(s.scope)) : app("none"))
    s isa Core.NewvarNode && return app("newvar", s.slot.id)
    if s isa Core.ReturnNode
        isdefined(s, :val) || no_place("a statement that can't be reached")
        return app("return", arg(s.val))
    elseif s isa Expr
        s.head === :(=) && return app("assign", (s.args[1]::Core.SlotNumber).id, rhs(s.args[2]))
        s.head === :leave && return app("leave", count(!isnothing, s.args))
        s.head === :pop_exception && return app("pop_exception", (s.args[1]::Core.SSAValue).id)
        s.head === :latestworld && return app("latestworld")
        s.head in NO_MEANING && return app("skip")
    end
    app("eval", rhs(s))
end

bundled(@nospecialize(x)) = x isa GlobalRef && x.name in (:PCRE_LIB, :libgmp, :libmpfr) && Base.moduleroot(x.mod) === Base
in_bundled(@nospecialize(x)) = x isa Expr && x.head in (:foreigncall, :foreignglobal) && Meta.isexpr(x.args[1], :tuple, 2) && bundled(x.args[1].args[2])

"Every operand of a statement, wherever it stands in it. The name of a library that comes with Julia is none: the image has only the function's name."
function operands(f, @nospecialize(x))
    in_bundled(x) && return foreach(y -> operands(f, y), [x.args[1].args[1]; x.args[2:end]])
    x isa Expr ? foreach(y -> operands(f, y), x.args) :
        x isa Core.ReturnNode ? isdefined(x, :val) && operands(f, x.val) :
        x isa Core.GotoIfNot ? operands(f, x.cond) :
        x isa Core.EnterNode ? isdefined(x, :scope) && operands(f, x.scope) : f(x)
    nothing
end

const NAMES = Set{Tuple{Module,Symbol}}

struct Ran
    method::Method
    name::String
    mentions::NAMES     # the names in its code
    sig::Any
    statics::Vector{Any}
    code::Vector{Any}
    slots::Vector{Any}
    lines::Vector{Any}
    file::Any
    generator::Any
    object::Int
end

const RAN = IdDict{Method,Union{Ran,NoPlace}}()
"A method in terms, made once. Ends in a NoPlace if one of its statements can't be written."
function ran(m::Method)
    r = get!(RAN, m) do
        try
            make_ran(m, K.only_generated(m) ? nothing : K.source(m))
        catch e
            e isa NoPlace || rethrow()
            e
        end
    end
    r isa Ran ? r : throw(r)
end

const NAMED_ONLY = IdDict{Method,Union{Ran,NoPlace}}()
"""
A method without its code. rc1 looked at it when it chose a method for a call of these programs, and took another; or a program only asked whether it's
there. With it, a wrong choice shows, and who runs it is told that the image doesn't have its code.
"""
only_named(m::Method) = get!(NAMED_ONLY, m) do
    try
        make_ran(m, nothing; generates = false)
    catch e
        e isa NoPlace || rethrow()
        e
    end
end

"In terms: with its code, or without it. Without code it may still have a generator, which makes the code."
function make_ran(m::Method, info::Union{Core.CodeInfo,Nothing}; generates = true)
    m_sig = m.module === K.Recorded && m.name === :return_type ? BRIDGE : m.sig
    vars, sig = Any[], m_sig
    while sig isa UnionAll
        push!(vars, tyvar(sig.var))
        sig = sig.body
    end
    used, mentions = Set{Int}(), NAMES()
    statements = info === nothing ? Any[] : info.code
    foreach(statements) do s
        operands(x -> x isa Core.SSAValue ? push!(used, x.id) : x isa GlobalRef ? push!(mentions, (x.mod, x.name)) : nothing, s)
    end
    code = Any[stmt(s, i in used) for (i, s) in enumerate(statements)]
    # The line that a stack trace shows for a statement: 0 where rc1 knows none
    lines = Any[max(0, Int(ccall(:jl_cdi_firstxy, NTuple{2,Int32}, (Any, Int32), info.debuginfo, i)[1])) for i in eachindex(statements)]
    file = replace(String(m.file), dirname(Sys.BINDIR) * "/" => "")
    name = free_name(string(spelled(String(m.name)), "‹", spelled(basename(file)), ":", m.line, "›"))
    generator = generates && isdefined(m, :generator) ? app("some", val(m.generator)) : app("none")
    its_object = object(Method, 0, string("the method ", m.name, ", ", file, ":", m.line))
    # A method that only has a generator has no body in its event. `Core.GeneratedFunctionStub` reads where it was written, and its arguments.
    if info === nothing
        for field in fieldnames(Method)
            push!(its_object.cells, field in (:file, :line, :isva, :nargs) ?
                app("some", val(getfield(m, field))) : app("none"))
        end
    end
    slots = Any[text(x) for x in (info === nothing ? Symbol[] : info.slotnames)]
    Ran(m, name, mentions, ty(m_sig), vars, code, slots, lines, text(file), generator, its_object.start)
end

# ---- The runs

"The world in which all programs begin: an image shows this one, whatever they define."
const WORLD = Ref{UInt}(0)
at_first(f, @nospecialize(xs...)) = Base.invoke_in_world(WORLD[], f, xs...)
is_old(m::Method) = m.primary_world <= WORLD[]

"How a name was bound then, as one of `Base`'s numbers."
binding_kind(m::Module, n::Symbol) = Base.binding_kind(Base.lookup_binding_partition(WORLD[], GlobalRef(m, n)))
# rc1 lets older code read a constant that was only defined later, but says so
has_value(m::Module, n::Symbol) = haskey(VARIABLES, (m, n)) ? VARIABLES[(m, n)] !== K.UNSET :
    binding_kind(m, n) != Base.PARTITION_KIND_BACKDATED_CONST && at_first(isdefinedglobal, m, n)
value_of(m::Module, n::Symbol) = haskey(VARIABLES, (m, n)) ? VARIABLES[(m, n)] : at_first(getglobal, m, n)
is_declared(m::Module, n::Symbol) = binding_kind(m, n) in (Base.PARTITION_KIND_DECLARED, Base.PARTITION_KIND_GLOBAL)

const OLD_TYPES = Base.IdSet{Core.TypeName}()       # of the programs' own modules, those that were there then
# Setup can add a method even to in(::TypeVar, ::IdSet{TypeVar}).
# Construct and use the private set in the world before loading the script.
function first_visit(seen, t::TypeVar)
    seen === nothing && (seen = Base.IdSet{TypeVar}())
    t in seen && return nothing
    push!(seen, t)
end
const WALK_WORLD = Ref(Base.get_world_counter())

# Carry no set until the first variable. Most steps see only data types.
# Thread the set across siblings, including the two arms of a union.
function type_names(f, @nospecialize(T), seen = nothing)
    if T isa DataType
        f(getfield(T, :name))
        for P in getfield(T, :parameters)
            seen = type_names(f, P, seen)
        end
    elseif T isa UnionAll
        seen = type_names(f, getfield(T, :var), seen)
        seen = type_names(f, getfield(T, :body), seen)
    elseif T isa TypeVar
        # Each occurrence leads to the same two bounds. Both callers collect
        # names without counting them. Share only within this walk, by identity.
        visited = Base.invoke_in_world(WALK_WORLD[], first_visit, seen, T)
        visited === nothing && return seen
        seen = visited
        type_names(f, getfield(T, :lb), seen)
        type_names(f, getfield(T, :ub), seen)
    elseif T isa Union{Union,Core.TypeofVararg,Core.TypeEq,Core.TypeEgal}
        for i in 1:nfields(T)
            isdefined(T, i) && (seen = type_names(f, getfield(T, i), seen))
        end
    end
    seen
end
const OWN_MODULES = Module[]     # those that the programs' file has made, without `Main`
const USINGS = Pair{Module,Vector{Module}}[]     # which modules `Main` and those used then: rc1's list has no worlds, and a program's own `using` adds to it
const VARIABLES = Dict{Tuple{Module,Symbol},Any}()       # their global variables with the values they had then, or UNSET
is_ours(m::Module) = m === Main || parentmodule(m) !== m && is_ours(parentmodule(m))
"`Main` and what the programs' file made in it: not `Base`, whose parent is `Main` too, nor the tools."
of_programs(m::Module) = m === Main || !(m in (Base, @__MODULE__(), K.P)) && parentmodule(m) !== m && of_programs(parentmodule(m))

K.MAY_NOTE[] = asked -> !any(x -> is_new(x isa Type ? x : typeof(x)), asked)

"""
Which names each module says are public when the programs begin. The flag belongs to no world, so it can't be read later: a program may have
set it by then.
"""
const PUBLIC = IdDict{Module,Set{Symbol}}()
function note_public(m::Module)
    haskey(PUBLIC, m) && return
    all_names = Base.unsorted_names(m; all = true)
    PUBLIC[m] = Set{Symbol}(n for n in all_names if Base.ispublic(m, n))
    for n in all_names
        (Base.isdeprecated(m, n) || !isdefinedglobal(m, n)) && continue
        x = getglobal(m, n)
        x isa Module && note_public(x)
    end
end
was_public(m::Module, n::Symbol) = n in PUBLIC[m]

function begin_the_world(m::Module = Main, seen = Base.IdSet{Module}())
    WORLD[] = Base.get_world_counter()
    m === Main && K.SCRIPT[] && isempty(SETUP) && get(ENV, "INDEX_ALIASES", "") == "1" && K.index_aliases()
    m === Main && foreach(note_public, [Main; Base.loaded_modules_array()])
    m === Main && union!(INITIAL_NAMES, Base.unsorted_names(Main; world = WORLD[]))
    # The prompt mutates this variable. The image must start with its old value.
    m === Main && (VARIABLES[(Base.MainInclude, :ans)] = Base.MainInclude.ans)
    m === Main && (VARIABLES[(Core, :_toplevel_eval)] = Core._toplevel_eval)
    push!(seen, m)
    m !== Main && of_programs(m) && push!(OWN_MODULES, m)
    of_programs(m) && push!(USINGS, m => usings_now(m))
    for n in names(m; all = true)
        there = isdefinedglobal(m, n)
        is_declared(m, n) && (VARIABLES[(m, n)] = there ? getglobal(m, n) : K.UNSET)
        there || continue
        x = getglobal(m, n)
        x isa Module && parentmodule(x) === m && !(x in seen) && begin_the_world(x, seen)
        type_names(tn -> push!(OLD_TYPES, tn), x isa Type ? x : typeof(x))
    end
    # The script driver has no binding in Main. Its prelude is already
    # loaded, including constructors the program may call indirectly.
    m === Main && !(K.P in seen) && begin_the_world(K.P, seen)
end

"Does this type mention one that a program made?"
function is_new(@nospecialize(T))
    if T isa DataType && isempty(getfield(T, :parameters))
        tn = getfield(T, :name)
        return is_ours(tn.module) && !(tn in OLD_TYPES)
    end
    new = Ref(false)
    type_names(tn -> new[] |= is_ours(tn.module) && !(tn in OLD_TYPES), T)
    new[]
end

"What a program came by when it ran on the toy."
struct Trace
    methods::Vector{Method}     # in the order in which they first ran
    ran::Base.IdSet{Method}     # the same, to look one up
    asked::NAMES                # names that a builtin was asked for: `Core.sizeof` in Julia is `getproperty(Core, :sizeof)`
    read::NAMES                 # names that a statement mentioned when it ran
    seen::Base.IdSet{Any}       # the types of all values, and all types that were values
    lent::Set{Tuple{Symbol,Any}}    # what the toy took from rc1: builtins, intrinsics, C functions
    calls::Base.IdSet{Any}      # the types, as a tuple type, of each call, and of each question which method would run
end
Trace() = Trace([], Base.IdSet{Method}(), NAMES(), NAMES(), Base.IdSet{Any}(), Set{Tuple{Symbol,Any}}(), Base.IdSet{Any}())
# without `calls`: a program that makes a type makes another one each time, and calls with it are always new
extent(t::Trace) = map(length, (t.methods, t.asked, t.read))
note_method(t::Trace, m::Method) = m in t.ran || !is_old(m) || (push!(t.ran, m); push!(t.methods, m); nothing)

"Notes what the last step gave, and what the next one will do."
function look(st, t::Trace)
    fr = st.frames[end]
    if 1 < fr.pc && fr.ssa[fr.pc-1] !== K.UNSET
        v = fr.ssa[fr.pc-1]
        is_new(typeof(v)) || push!(t.seen, typeof(v))
        v isa Type && !is_new(v) && push!(t.seen, v)
    end
    m = fr.code.method
    m === nothing || note_method(t, m)
    s = fr.code.info.code[fr.pc]
    operands(x -> x isa GlobalRef && push!(t.read, (x.mod, x.name)), s)
    nothing
end

mutable struct Program
    f::Any
    given::Any          # makes its arguments: anew for each run, since a call may change them
    trace::Trace
    ended::Any          # how rc1 ends it: whether it threw, and what it answered or threw
    steps::Int          # on the toy
    why::String         # it's left out, or ""
    defines::Bool       # it defines something, so it ends otherwise when it runs again
    wrote::Any          # what rc1 wrote to the streams 1 and 2
    note::String        # the toy ends it otherwise than rc1, or ""
    stops_at::String    # the C function that the definition doesn't have, or "": only with UNTIL_UNWRITTEN
end
Program(@nospecialize(f), given = () -> Any[]) = Program(f, given, Trace(), nothing, 0, "", false, (UInt8[], UInt8[]), "", "")

const PATIENCE = parse(Int, get(ENV, "PATIENCE", "1000000"))      # steps of the toy, for one program

# UNTIL_UNWRITTEN: a program's run ends where the definition has to stop, at the first call of a C function that table.tsv gives no row. Its image has
# what it needs up to there, and what rc1 does afterwards doesn't matter. The checker still has to say that it stops there.
haskey(ENV, "UNTIL_UNWRITTEN") && for line in eachline(joinpath(@__DIR__, "..", "table.tsv"))
    row = split(line, '\t')
    row[2] == "foreign" && row[11] == "-" && push!(K.STOPS_AT, row[1])
end

"""
Small things of `Base` and of the prelude that the definition may call where the toy did not: a hash table's keys collide there and not here, since the
numbers of objects differ, and rc1's `GlobalRef` has its binding at hand. So every image has their methods.
"""
function detours()
    t = Memory{Any}(undef, 32)      # a table without a free place
    for i in 1:32
        t[i] = i
    end
    K.P.table_find(t, :absent)
    Int32(true)
    Base.cconvert(Int32, true)
    nothing
end
function look_at_detours!(t::Trace)
    # Keep the nested dispatch questions, but do not export our driver
    # or the binding it uses to reach the prelude. Preserve prior uses.
    entry = Tuple{typeof(detours)}
    called, asked = entry in K.QUESTIONS, (K, :P) in K.ASKED
    lent = copy(K.LOANS)
    K.run(detours, Any[], WORLD[]) do st
        st.frames[end].code.method === only(methods(detours)) || look(st, t)
    end
    called || delete!(K.QUESTIONS, entry)
    asked || delete!(K.ASKED, (K, :P))
    empty!(K.LOANS); merge!(K.LOANS, lent)
end

const LOWERINGS = IdDict{Any,Vector{Any}}()   # what the lowerer was asked in the last run of each program: module, edition, answer

"Runs a program on the toy. Gives how it ended."
function toy!(p::Program; freeze = false)
    empty!(K.OPEN_QUESTIONS); empty!(K.LOWERED); empty!(K.EDITIONS); empty!(K.LOANS); empty!(K.QUESTIONS); empty!(K.ASKED); empty!(K.GENERATED)
    # The prelude keeps what a generator made. A run that finds it there from an earlier one doesn't call the generator, and so doesn't ask which
    # methods that takes. The image begins with nothing kept.
    K.P.GENERATED.first = nothing
    steps = Ref(0)  # A typed cell avoids boxing the counter at every statement.
    (p.steps, threw, value), wrote = captured() do
        try
            K.run(p.f, p.given(), WORLD[]) do st
                (steps[] = st.run.steps) < PATIENCE || throw(K.Stop(string("over ", PATIENCE, " steps")))
                # The watch runs before the statement. A helper's first
                # statement can already change a literal in its own code.
                if freeze && st.frames[end].pc == 1
                    m = st.frames[end].code.method
                    m === nothing || !is_old(m) || ran(m)
                end
                look(st, p.trace)
            end
        catch e
            e isa Union{K.Left,K.Unwritten} || rethrow()
            steps[], false, e
        end
    end
    # The editions come last, without an answer of the lowerer: should it be asked once more than here, the definition refuses what stands there.
    LOWERINGS[p.f] = [K.LOWERED; unique((m, Int(ed), nothing) for (m, ed) in K.EDITIONS)]
    union!(get!(() -> Base.IdSet{Any}(), asked_calls, p), K.QUESTIONS)
    union!(get!(() -> Base.IdSet{Any}(), open_calls, p), K.OPEN_QUESTIONS)
    look_at_detours!(p.trace)
    union!(p.trace.lent, keys(K.LOANS)); union!(p.trace.calls, K.QUESTIONS); union!(p.trace.asked, K.ASKED)
    foreach(m -> note_method(p.trace, m), K.GENERATED)
    (threw, value), wrote
end
function natively(p::Program)
    captured() do
        try
            false, Base.invokelatest(p.f, p.given()...)
        catch e
            true, e
        finally
            K.forget_tasks()
        end
    end
end

const captured = K.captured
const outputs = K.outputs

"rc1 lets `Core._abstracttype(Main, :T, Core.svec(1))` through, and then even `isa` on the answer reads a wild address."
broken(@nospecialize(x)) = typeof(x) === UnionAll && typeof(getfield(x, :var)) !== TypeVar

"No object, and holds none: only then can a checker compare it as a term."
plain(@nospecialize(x)) = !broken(x) && _plain(x)
_plain(@nospecialize(x)) = x isa Union{Type,Symbol,Module} || !(x isa Core.TypeofVararg) && !ismutable(x) &&
    (isprimitivetype(typeof(x)) ? writable(x) : all(i -> isdefined(x, i) && plain(getfield(x, i)), 1:nfields(x)))

"A checker can compare it, since its Strings can be compared by their letters."
comparable(@nospecialize(x)) = !broken(x) && _comparable(x)
_comparable(@nospecialize(x)) = x isa String || plain(x) || !(x isa Union{Type,Symbol,Module,Core.TypeofVararg}) && !ismutable(x) &&
    !isprimitivetype(typeof(x)) && all(i -> isdefined(x, i) && comparable(getfield(x, i)), 1:nfields(x))

"An exception, field by field: a gap where it holds what can't be compared, or counts worlds."
function what_threw(@nospecialize(e))
    vs = app("empty")
    for i in nfields(e):-1:1
        fits = fieldname(typeof(e), i) !== :world && isdefined(e, i) && comparable(getfield(e, i))
        vs = fits ? app("more", val(getfield(e, i)), vs) : app("gap", vs)
    end
    app("struct", ty(typeof(e)), vs)
end

same_end((threw, a), (threw_too, b)) = threw == threw_too && (threw ? typeof(a) === typeof(b) :
    a === b || a isa Type && b isa Type && a == b || !plain(a) && shown(a) == shown(b))

"One line of what a value looks like in Julia."
shown(@nospecialize(x)) = replace(repr(x), '\n' => ' ')

const DEFINERS = (:jl_eval_thunk, :jl_method_def, :define_method, :declare_const, :declare_global)

"What was written, without the numbers in `@world(T, 44590:44593)`: they count what Julia had defined before the program, so each host has its own."
worldless(said) = replace(said, r"@world\((.*?), \d+:\d+\)" => s"@world(\1, _)")

"Runs a program on the toy and in rc1, and looks whether all that it needs can be written."
function try_out!(p::Program, start = starting_state(); isolated = false)
    says((threw, x)) = string(threw ? "throws " : "answers ", shown(x))
    p.why = try
        ran(which(p.f, Tuple{map(Core.Typeof, p.given())...}))      # first, since a run may change the literals in its code
        check_start(start)
        discover = isolated ? (q -> toy!(q; freeze = true)) : toy!
        ended, wrote = checked_run(discover, p, start)
        p.defines = any(((_, w),) -> (w isa Symbol ? w : nameof(w)) in DEFINERS, p.trace.lent)
        ended[2] isa K.Unwritten && ((p.stops_at, p.defines, ended) = (ended[2].name, true, (false, nothing)))     # `defines`: it runs once
        p.ended, p.wrote = p.defines || isolated ? (ended, wrote) : checked_run(natively, p, start)
        foreach(ran, p.trace.methods)
        for (m, n) in union(p.trace.read, p.trace.asked)
            has_value(m, n) && !writable(value_of(m, n)) && no_place(m, ".", n)
        end
        # If the toy ends otherwise than rc1, one of them may have seen what the other left behind: `batch` asks another rc1
        p.note = p.stops_at != "" ? string("the toy stopped at ", p.stops_at) : !same_end(p.ended, ended) ? string("the toy ", says(ended), ", and rc1 ", says(p.ended)) : p.wrote != wrote ? "the toy writes otherwise" : ""
        ""
    catch e
        e isa Union{NoPlace,K.Stop} || rethrow()
        first(split(sprint(showerror, e), '\n'))
    end
end

"""
How each program ends in another rc1, where the toy hasn't run: by its name, what `ending` says, and what it wrote to the two streams. Asked for those
that define something, since nobody has defined it there yet, and for those that the toy and rc1 end differently here.
"""
function alone(file)
    # run_alone uses plain file descriptors. Its report can exceed the space
    # in a nonblocking pipe, even when the toy only needs a short prefix.
    out = mktemp() do _, io
        run(pipeline(`$(Base.julia_cmd()) --startup-file=no --threads=1 $ENTRY --alone $file`, stdout = io))
        seekstart(io)
        read(io, String)
    end
    Dict(name => (said, (hex2bytes(one), hex2bytes(two))) for (name, one, two, said) in
        (split(l, '\t'; limit = 4) for l in split(out, '\n') if startswith(l, r"t\d+\t")))
end
ending((threw, x), wrote) = string(threw ? string("throws ", typeof(x)) : string("answers ", shown(x)), all(isempty, wrote) ? "" : string(", writes ", map(String ∘ copy, wrote)))
startswith_bytes(all, start) = length(all) >= length(start) && view(all, eachindex(start)) == start
# Keep the script entry out of Main, including in the separate native run.
const DRIVER = DRIVER_HOST === Main ? Module(:Driver) : DRIVER_HOST
function tests(called = r"^t\d+$")
    m = isdefinedglobal(DRIVER, :t001) ? DRIVER : Main
    sort!([getglobal(m, n) for n in names(m; all = true) if occursin(called, String(n)) && hasmethod(getglobal(m, n), Tuple{})];
        by = f -> which(f, Tuple{}).line)
end

# ---- Programs that leave: `x001()` and so on, which end with `exit(n)`. rc1 runs each in a process of its own.

const DIDNT_LEAVE = 99
function run_leaving(name)
    plain_streams()
    yield()
    Base.invokelatest(getglobal(Main, Symbol(name)))
    ccall(:_exit, Cvoid, (Cint,), DIDNT_LEAVE)
end
function leaves_natively(p::Program, file)
    paths = outputs()
    done = run(pipeline(ignorestatus(`$(Base.julia_cmd()) --startup-file=no --threads=1,0 $ENTRY --leave $file $(nameof(p.f))`), stdout = paths[1], stderr = paths[2]))
    wrote = map(read, paths)
    foreach(rm, paths)
    done.exitcode, wrote
end

"Discovery runs the hooks of this process. Restore them before writing the initial state or trying another run."
function preserving_hooks(f)
    hooks = Base.atexit_hooks
    start, size = hooks.ref, hooks.size
    kept = copy(start.mem)
    finished = Base._atexit_hooks_finished
    try
        return f()
    finally
        for i in eachindex(kept)
            isassigned(kept, i) ? (start.mem[i] = kept[i]) : isassigned(start.mem, i) && Base._unsetindex!(start.mem, i)
        end
        setfield!(hooks, :ref, start)
        setfield!(hooks, :size, size)
        setglobal!(Base, :_atexit_hooks_finished, finished)
    end
end

function leaves!(p::Program)
    preserving_hooks() do
        K.MAY_LEAVE[] = true
        try
            toy!(p)
        finally
            K.MAY_LEAVE[] = false
        end
    end
end

function try_leaving!(p::Program, file, start)
    p.why = try
        ran(which(p.f, Tuple{}))
        checked_run(leaves!, p, start)       # to see what it needs
        # only the program's own: `Base`'s hooks count in a table each time how often it was changed
        looked_at = [(m, n) for (m, n) in names_in([p]) if of_programs(m) && has_value(m, n) && writable(at_first(getglobal, m, n))]
        before = snapshot(looked_at)
        ended, wrote = checked_run(leaves!, p, start)
        status, p.wrote = leaves_natively(p, file)
        p.ended = false, K.Left(status)
        foreach(ran, p.trace.methods)
        p.note = !(ended[2] isa K.Left) ? "the toy doesn't leave" : ended[2].status != status ? string("the toy leaves with ", ended[2].status) :
            p.wrote != wrote ? "the toy writes otherwise" : ""
        same(before, snapshot(looked_at)) ? "" : "it changes a global"
    catch e
        e isa Union{NoPlace,K.Stop} || rethrow()
        first(split(sprint(showerror, e), '\n'))
    end
end
"The three streams as plain files. rc1 makes others, by what the shell gives it, which hold pointers. What a program writes is the same."
function plain_streams()
    foreach((name, n) -> setglobal!(Base, name, Base.Filesystem.File(RawFD(n))), (:stdin, :stdout, :stderr), 0:2)
    # The runtime keeps separate handles for JL_STDOUT and JL_STDERR.
    # Make jl_printf use descriptors 1 and 2 too, so captured redirects
    # warnings along with the program's writes (rc1 src/jl_uv.c:753–757).
    Base._redirect_io_cglobal(nothing, 1)
    Base._redirect_io_cglobal(nothing, 2)
end

function run_alone()
    plain_streams()
    yield()     # Julia's own tasks go first, since `natively` empties the queue
    for f in tests()
        ended, wrote = natively(Program(f))
        println(nameof(f), '\t', join(map(bytes2hex, wrote), '\t'), '\t', ending(ended, wrote))
    end
end

"All that these globals lead to, as a list. As long as nothing of it changes, it comes out the same."
function snapshot(names)
    places, todo = IdDict{Any,Int}(), Any[]
    function noted(@nospecialize(x))
        (x isa Union{Type,TypeVar,Symbol,Module,GlobalRef,Core.TypeName,Core.TypeofVararg,String} || isprimitivetype(typeof(x))) && return x
        x isa Core.SimpleVector && return Any[typeof(x), Any[noted(y) for y in x]]
        x isa GenericMemoryRef && return Any[typeof(x), noted(x.mem), Core.memoryrefoffset(x)]
        # A link is distinct from an integer. Keep the object for identity
        # comparison by === and freeze its cells once in the traversal below.
        ismutable(x) && return (get!(() -> (push!(todo, x); length(todo)), places, x), x)
        Any[typeof(x), Any[isdefined(x, i) ? noted(getfield(x, i)) : K.UNSET for i in 1:nfields(x)]]
    end
    all = Any[noted(at_first(getglobal, m, n)) for (m, n) in names]
    n = 0
    while (n += 1) <= length(todo)
        x = todo[n]
        push!(all, x isa GenericMemory && isbitstype(eltype(x)) ? GC.@preserve(x, unsafe_string(Ptr{UInt8}(pointer(x)), sizeof(x))) :
            x isa GenericMemory ? Any[isassigned(x, i) ? noted(x[i]) : K.UNSET for i in eachindex(x)] :
            Any[isdefined(x, i) ? noted(getfield(x, i)) : K.UNSET for i in 1:nfields(x)])
    end
    all
end
same(@nospecialize(a), @nospecialize(b)) =
    a isa Vector{Any} && b isa Vector{Any} ? length(a) == length(b) && all(i -> same(a[i], b[i]), eachindex(a)) : a === b

include("setup.jl")
const SETUP = Expr[]
const SCRIPT_HOOKS = Ref(false)
const MAIN_ORDER = Symbol[]
const INITIAL_NAMES = Set{Symbol}()

# Decode the statements only after loading setup in this process. Each
# step carries an index in one stream, including any skipped setup steps.
function captured_inputs(serialization, inputs, bytes, written, order = Symbol[], hooks = false)
    SCRIPT_HOOKS[] = hooks
    append!(MAIN_ORDER, order)
    # Deserializing a GlobalRef may allocate a slot. Reserve the clean
    # order first. These references do not assign a value or a flag.
    foreach(n -> GlobalRef(Main, n), order)
    io = IOBuffer(bytes)
    reader = serialization.Serializer(io)
    saved = Any[]
    while !eof(io)
        push!(saved, serialization.deserialize(reader))
    end
    length(saved) == written || error("the lowerer saved ", written, " objects, and here are ", length(saved))
    for (_, steps) in inputs, i in eachindex(steps)
        kind, n = steps[i]
        kind in (:thunk, :value, :stdout, :stderr) || error("cannot replay a rejected statement")
        steps[i] = (kind, saved[n])
    end
    inputs
end

"""
The program is alone in `Main`, as in a plain Julia: the names of this module and of the prelude go before it runs, and what is here finds both without
them. A file that brings this one in for its own use keeps them.
"""
function leave_main()
    abspath(PROGRAM_FILE) == @__FILE__() || return
    for (n, m) in (:Export => @__MODULE__, :Prelude => K.P)
        isdefinedglobal(Main, n) && getglobal(Main, n) === m && Base.delete_binding(Main, n)
    end
end

"A lowered statement may already refer to a package or a helper's type. Load it before reading that statement."
function script_inputs(serialization, path)
    K.SCRIPT[] = true
    DRIVER_HOST === Main && leave_main()
    open(path) do io
        record = serialization.deserialize(io)
        if record isa Tuple && first(record) === :setup
            append!(SETUP, last(record))
            ScriptSetup.load(deepcopy(SETUP))
            record = Base.invokelatest(serialization.deserialize, io)
        end
        record isa Tuple && first(record) === :captured || return record
        Base.invokelatest(captured_inputs, serialization, record[2:end]...)
    end
end

# The image is written after discovery. Watch the program's writable
# globals from the start. A script with setup also brings in packages.
function setup_roots()
    roots = NAMES()
    todo = Module[Main; OWN_MODULES]
    isempty(SETUP) || append!(todo, Base.loaded_modules_array())
    seen = Base.IdSet{Module}((Core, Base, @__MODULE__(), K.P))
    while !isempty(todo)
        m = pop!(todo)
        m in seen && continue
        push!(seen, m)
        for n in names(m; all = true)
            isdefinedglobal(m, n) || continue
            x = getglobal(m, n)
            x isa Module && parentmodule(x) === m && push!(todo, x)
            isconst(m, n) && (x isa Union{Module,Symbol,Type,String} || isbits(x)) && continue
            writable(x) && push!(roots, (m, n))
        end
    end
    collect(roots)
end

# Check before replay, even if discovery stopped. Skipping just the
# offender in a batch could leave its neighbours with a different start.
function starting_state()
    roots = setup_roots()
    (roots, snapshot(roots))
end
function check_start((roots, before), during = "")
    same(before, snapshot(roots)) && return
    # A setup script has only one entry and already reports exclusions.
    isempty(SETUP) || no_place("a script if it changes a global from setup")
    error("a program global changed during export", during, ", refusing the entire image")
end
function checked_run(run, p, start)
    try
        K.SCRIPT[] || return run(p)
        preserving_hooks() do
            before = copy(Base.atexit_hooks)
            answer = run(p)
            # The lowerer's run only tells us whether to include the
            # shutdown code. Never silently leave new hooks behind.
            if !(answer[1][2] isa K.Unwritten) && !isempty(Base.atexit_hooks) && !ScriptSetup.same_hooks(before)
                no_place("a script with pending exit hooks")
            end
            answer
        end
    finally
        check_start(start, p.f isa Function ? string(", when ", nameof(p.f), " ran") : "")
    end
end

"The names the code mentions or asks for. A script with setup brings just its entry point and what it reaches."
function names_in(programs)
    names = NAMES()
    if isempty(SETUP)
        for m in (Main, OWN_MODULES...), n in Base.names(m; all = true)
            startswith(string(n), "#") && continue      # the names of functions' types: only if somebody asks
            has_value(m, n) && value_of(m, n) === @__MODULE__() && continue
            (has_value(m, n) || is_declared(m, n)) && n !== nameof(m) && !(n in (:eval, :include)) && (!has_value(m, n) || writable(value_of(m, n))) && push!(names, (m, n))
        end
    else
        push!(names, (DRIVER, :t001))
    end
    for p in programs
        foreach(m -> union!(names, ran(m).mentions), p.trace.methods)
        union!(names, p.trace.asked, p.trace.read)
    end
    names
end

"""
Runs the programs until a whole round brings up nothing new and leaves every global as it was. Then each run finds the globals as the image will say,
whatever ran before it. The first rounds may differ, since `Base` makes some things only when they are first asked for.
"""
function settle!(programs, start = starting_state())
    steady = false
    while !steady
        steady = true
        kept = filter(p -> p.why == "" && !p.defines, programs)
        changing = [(m, n) for (m, n) in names_in(kept) if has_value(m, n) && (x = at_first(getglobal, m, n); writable(x)) &&
            !(at_first(isconst, m, n) && (x isa Union{Type,Module,Symbol,String} || isbits(x)))]
        before = snapshot(changing)
        for p in kept
            extent_before, ended, wrote, note = extent(p.trace), p.ended, p.wrote, p.note
            try_out!(p, start)
            now = snapshot(changing)
            if p.why == ""
                p.why = !same_end(ended, p.ended) || wrote != p.wrote ? "it ends otherwise after the other programs" : !same(before, now) ? "it changes a global" : p.note != note ? string("not judged: ", p.note == "" ? "in its first run, " * note : p.note) : ""
            end
            steady &= p.why == "" && extent(p.trace) == extent_before
            before = now
        end
    end
end

# ---- What goes into an image

function begin_with_the_known()
    plain = Module()        # where a program has given none of these names another meaning
    Core.eval(plain, :(const Prelude = $(K.P)))
    for (i, line) in enumerate(KNOWN)
        number(Base.unwrap_unionall(Core.eval(plain, Meta.parse(line))).name) == i - 1 || error("known.txt names one type twice: ", line)
    end
end

"""
From which module does this one have the name by `using`? Only asked of the programs' own modules. Of `Base` and the like an image says that all names
are their own, which nobody can tell apart as long as no program defines a name there.
"""
function giver(m::Module, n::Symbol)
    of_programs(m) && binding_kind(m, n) in (Base.PARTITION_KIND_IMPLICIT_CONST, Base.PARTITION_KIND_IMPLICIT_GLOBAL) || return nothing
    for used in get(Dict(USINGS), m, usings_now(m))
        Base.isexported(used, n) && has_value(used, n) && return used
    end
    no_place("the module that gives ", m, " the name ", n)
end

"The module and the name that an `import A: x`, or a `using A: x`, gives this name to, and whether it was an `import`. Again only for the programs' own."
function brought_in(m::Module, n::Symbol)
    of_programs(m) || return nothing
    p = Base.lookup_binding_partition(WORLD[], GlobalRef(m, n))
    Base.binding_kind(p) in (Base.PARTITION_KIND_EXPLICIT, Base.PARTITION_KIND_IMPORTED) || return nothing
    there = getfield(getfield(p, :restriction), :globalref)
    there.mod, there.name, Base.binding_kind(p) == Base.PARTITION_KIND_IMPORTED
end

"The modules that this one uses by now. All that rc1 lists count, also those that give no name: two of them may export one name, and then nobody has it."
usings_now(m::Module) = Module[k for k in ccall(:jl_module_usings, Any, (Any,), m)]

"What the names mean, and which have no place."
function meanings(names)
    # A fresh module has no names at the start of the image.
    filter!(pair -> !(first(pair) in K.BARE), names)
    known, left_out = Tuple{App,String}[], String[]
    if any(m -> m.module === K.P && m.name === :expand_macro, K.METHODS)
        push!(known, (app("expander", val(K.P.expand_macro)), "macro expansion callback"))
    end
    if (Core, :_toplevel_eval) in names && K.FRONTEND isa Function && nameof(K.FRONTEND) === :__script_exit_eval
        push!(known, (app("frontend", val(K.FRONTEND)), "installed top-level lowerer"))
    end
    usings, later = USINGS, [m => usings_now(m) for m in (Main, OWN_MODULES...)]
    # what the program's own modules get by a `using` that they ran themselves: only now is it known which modules they use
    late = unique((k, n) for (m, n) in names if of_programs(m) && giver(m, n) === nothing && !has_value(m, n)
        for k in ccall(:jl_module_usings, Any, (Any,), m) if Base.invokelatest(Base.isexported, k, n) && has_value(k, n))
    # what two of them export: the program may ask for it by a name that it makes
    for (m, ks) in later, k in ks, n in (of_programs(k) ? Base.names(k) : Symbol[]), j in ks
        j !== k && all(k -> has_value(k, n) && Base.invokelatest(Base.isexported, k, n), (j, k)) && append!(late, ((j, n), (k, n)))
    end
    unique!(late)
    names, todo = NAMES(), [collect(names); late]
    while !isempty(todo)
        x = pop!(todo)
        x in names && continue
        push!(names, x)
        from, by_using = brought_in(x...), giver(x...)
        from === nothing || push!(todo, (from[1], from[2]))
        by_using === nothing || push!(todo, (by_using, x[2]))
    end
    given = Dict((m, n) => giver(m, n) for (m, n) in names if giver(m, n) !== nothing)
    # A name that a module hasn't itself may come from each module that it uses. Of the others' names, too, the image has to say whether they're exported
    for (m, n) in collect(names), k in get(Dict(later), m, Module[])
        of_programs(k) || !haskey(given, (m, n)) && (has_value(m, n) || is_declared(m, n)) || push!(names, (k, n))
    end
    for (k, n) in sort!(late; by = p -> (home(p[1]), String(p[2])))
        any(p -> p.second === k && p.first[2] === n, given) || push!(known, (app("exports", home(k), text(n)), string(plainly(k), " exports ", n)))
    end
    for (m, k) in sort!(unique([[(m, k) for ((m, _), k) in given]; [(m, k) for (m, ks) in usings for k in ks]]); by = p -> map(home, p))
        push!(known, (app("uses", home(m), home(k)), string(plainly(m), " uses ", plainly(k))))
    end
    for (m, n) in sort!(collect(union(names, ((k, n) for ((_, n), k) in given))); by = p -> (home(p[1]), String(p[2])))
        said = string(plainly(m), ".", n)
        if haskey(given, (m, n))
            push!(known, (app("exports", home(given[(m, n)]), text(n)), string(plainly(given[(m, n)]), " exports ", n)))
        elseif !has_value(m, n) && !is_declared(m, n)
            # in a module that isn't here whole, the image has to say so
            push!(known, (app("means", home(m), text(n), of_programs(m) ? app("imported", NOWHERE, text(n), "false") : app("constant", app("none"))), said * " means nothing"))
        elseif brought_in(m, n) !== nothing
            k, there, by_import = brought_in(m, n)
            push!(known, (app("means", home(m), text(n), app("imported", home(k), text(there), string(by_import))), string(said, " is ", plainly(k), ".", there)))
        elseif has_value(m, n) && !writable(value_of(m, n))
            push!(left_out, string(said, " is ", summary(value_of(m, n))))
        else
            push!(known, (app("means", home(m), text(n), meaning(m, n)), said))
        end
    end
    # and whether such a name is exported, where not all of the module's names are here
    said_so = Set((app.args[1], app.args[2]) for (app, _) in known if app.head == "exports")
    for (m, n) in sort!(collect(names); by = p -> (home(p[1]), String(p[2])))
        of_programs(m) || !at_first(Base.isexported, m, n) || (home(m), text(n)) in said_so ||
            push!(known, (app("exports", home(m), text(n)), string(plainly(m), " exports ", n)))
    end
    # all that the program's own modules export, since a program may begin to use one
    for m in (Main, OWN_MODULES...), n in sort!(Base.names(m))
        Base.isexported(m, n) && n !== nameof(m) && !any(p -> p.second === m && p.first[2] === n, given) &&
            push!(known, (app("exports", home(m), text(n)), string(plainly(m), " exports ", n)))
    end
    # all=true retains hidden and deprecated bindings. Only public and exported names can pass
    # the default filter outside Main. Their relative order is the runtime binding order.
    for m in sort!([m for m in K.DIRECTORIES if haskey(PUBLIC, m)]; by = home)
        entries = [(text(n), string(at_first(Base.isexported, m, n)), string(at_first(Base.isdeprecated, m, n)))
            for n in Base.unsorted_names(m; all = true, world = WORLD[]) if was_public(m, n) || at_first(Base.isexported, m, n)]
        push!(known, (app("directory", home(m), string(m === Main), entries), string("public names of ", plainly(m))))
    end
    # `Base` has more names than are here. Who asks for one of them isn't told that it means nothing, but that the image doesn't have it
    for m in sort!(unique(m for (m, _) in names); by = home)
        of_programs(m) || push!(known, (app("uses", home(m), ELSEWHERE), string("not all names of ", plainly(m), " are here")))
    end
    # Nor has it all of the program's own: not `include`, nor what the shapes have no place for. Then it says of what comes by `using` that the module
    # itself hasn't it
    for m in (Main, OWN_MODULES...)
        any(n -> !((m, n) in names) && has_value(m, n), Base.names(m; all = true)) || continue
        push!(known, (app("uses", home(m), UNSEEN), string("not all names of ", plainly(m), " are here, but all that it exports")))
        for (k, n) in sort!([p for p in keys(given) if p[1] === m]; by = p -> String(p[2]))
            push!(known, (app("means", home(m), text(n), app("imported", NOWHERE, text(n), "false")), string(plainly(m), " has no ", n, " of its own")))
        end
    end
    known, left_out
end
const ELSEWHERE, NOWHERE, UNSEEN = 1_000_000, 1_000_001, 1_000_002      # the numbers of no modules

"The names of all objects and variables in these terms, and in the objects that they lead to."
function starts(xs)
    found, seen, todo = Set{Int}(), Base.IdSet{Any}(), Any[xs...]
    cells = Dict(o.start => o.cells for o in OBJECTS)
    while !isempty(todo)
        x = pop!(todo)
        if x isa Named
            x in seen || (push!(seen, x); push!(todo, x.term))
        elseif x isa Vector || x isa Tuple
            append!(todo, x)
        elseif x isa App
            append!(todo, x.args)
            x.head == "start" && !(x.args[1] in found) && (push!(found, x.args[1]); append!(todo, get(cells, x.args[1], [])))
        end
    end
    found
end

"In the order of how they are written, which is asked once for each: `sort!(xs; by = string)` asks at each comparison, and that was most of an export."
function by_text(types)
    xs = collect(Any, types)
    xs[sortperm(String[string(x) for x in xs])]
end

"Every type that turned up in the run, and then all that the declarations themselves mention. So this comes last."
function declarations(seen; with_fields = true)
    foreach(ty, by_text(seen))
    ds = Declaration[]
    while length(ds) < length(DECLARED)
        push!(ds, declare(DECLARED[length(ds)+1]; with_fields))
    end
    ds
end

"""
What rc1 looked at when it chose the methods for these calls: all that match, but for those that ran, which are in the image anyway. And the calls for
which it has none.
"""
function matching(calls, ran_ones)
    named, without = IdDict{Method,Ran}(), Any[]
    of_callee = IdDict{Any,Vector{Method}}()        # `_methods_by_ftype` leaves out what a better method covers, so it's asked for all calls at once
    for tt in by_text(calls)
        is_new(tt) && continue
        tt isa DataType && !isempty(tt.parameters) || continue
        all_methods = get!(of_callee, tt.parameters[1]) do
            Method[m.method for m in Base._methods_by_ftype(Tuple{tt.parameters[1],Vararg{Any}}, -1, WORLD[])]
        end
        found = filter(m -> tt <: m.sig, all_methods)
        isempty(found) && push!(without, tt)
        whole_query(tt) && (found = all_of(tt.parameters[1]))
        for m in found
            m in ran_ones && continue
            r = only_named(m)
            r isa Ran && (named[m] = r)
        end
    end
    sort!(collect(Ran, values(named)); by = r -> r.object), without
end

"""
The bindings of the functions that got here as values, and whose names have a second `#`. rc1 gives such a function its whole name, and a closure not, and an
image tells them apart by the binding.
"""
function named_functions(known)
    there = Set(string(k.args[1], " ", whole(k.args[2])) for (k, _) in known if k.head == "means")
    found = Tuple{App,String}[]
    for tn in DECLARED
        d, x = Base.unwrap_unionall(tn.wrapper)::DataType, String(tn.name)
        d <: Function && isdefined(d, :instance) && x == string("#", tn.singletonname) && occursin('#', x[nextind(x, 1):end]) || continue
        m, n = tn.module, tn.singletonname
        string(home(m), " ", whole(text(n))) in there && continue
        push!(found, (app("means", home(m), text(n), app("constant", app("some", val(d.instance)))), string(plainly(m), ".", n)))
    end
    found
end

include("coverage.jl")
include("omitted.jl")

"All that an image of these programs says. `others` are the terms that will stand beside it."
function gather(programs, others)
    all(what) = foldl(union!, (getfield(p.trace, what) for p in programs); init = Base.IdSet{Any}())
    methods = Ran[ran(m) for m in unique(m for p in programs for m in p.trace.methods)]
    named, without = matching(all(:calls), Base.IdSet{Any}(r.method for r in methods))
    tree = exclusions(programs, all(:calls), [named; methods], without)
    inventory = inventories(all(:calls), [named; methods])
    known, left_out = meanings(names_in(programs))
    # A public declaration sets a bit on a binding without changing the
    # world. Give those bits individual cells only in scripts that set one.
    if K.SCRIPT[] && haskey(K.LOANS, (:c_function, :jl_module_public)) && Main in K.DIRECTORIES
        flags = map(MAIN_ORDER) do name
            o = object(Bool, 1, "the public flag of a Main binding")
            push!(o.cells, app("some", val(false)))
            (text(name), app("start", o.start))
        end
        push!(known, (app("public_flags", flags), "public declarations in Main"))
    end
    # programs that were tried and left out may have brought up objects
    needed = starts([tree, others..., (first(k) for k in known)..., (x for r in [named; methods] for x in (r.code, r.generator, app("start", r.object)))...])
    filter!(o -> o.start in needed, OBJECTS)
    declared = declarations(all(:seen))
    append!(known, named_functions(known))
    # Everything after this marker is a new definition. An ordered slot
    # alone gives no evidence that the name has a meaning yet.
    if Main in K.DIRECTORIES && !isempty(MAIN_ORDER) && issubset(INITIAL_NAMES, MAIN_ORDER)
        slots = [(text(n), string(n in INITIAL_NAMES)) for n in MAIN_ORDER]
        push!(known, (app("main_order", slots), "slots of Main and initial visibility"))
    end
    # A world of the image is a number of these events. A generator runs in the world of its method, which sees what Julia had then: so the old methods
    # stand in Julia's order. The prelude's are there from the start, as the toy has it.
    age(r) = r.method.module in (K.P, K.Recorded) ? UInt(0) : r.method.primary_world
    (; methods = sort([named; methods]; by = age), tree, inventory, without, meanings = known, left_out, declarations = declared, lent = foldl(union, (p.trace.lent for p in programs); init = Set{Tuple{Symbol,Any}}()))
end

function meaning(m::Module, n::Symbol)
    now = has_value(m, n) ? app("some", val(value_of(m, n))) : app("none")
    at_first(isconst, m, n) && return app("constant", now)
    T = at_first(Core.get_binding_type, m, n)
    o = object(T, 8, string("the global ", m, ".", n))
    push!(o.cells, now)
    binding_kind(m, n) == Base.PARTITION_KIND_DECLARED ? app("declared", app("start", o.start)) : app("variable", app("start", o.start), ty(T))
end

# ---- The file

record(pairs...) = string("record { ", join((string(k, " = ", whole(v)) for (k, v) in pairs), "; "), " }")

"AnTT takes no other white space than a blank and the end of a line, not even in a comment."
in_comment(x) = map(c -> c == ' ' || isvalid(c) && isprint(c) && !isspace(c) ? c : '␣', x)

"A list, each member on a line of its own with a comment."
function a_list(io, name, type, members)
    println(io, "\nabbrev ", name, " : List ", type)
    name = chopprefix(name, "pub ")
    isempty(members) && return println(io, name, " = []")
    println(io, name, " = [")
    for (i, (term, note)) in enumerate(members)
        println(io, "  ", term, i < length(members) ? "," : "", "  -- ", in_comment(note))
    end
    println(io, "]")
end

"Long lists of short things, some to a line."
function filled(xs, indent, width = 130)
    lines, line = String[], indent
    for (i, x) in enumerate(xs)
        x = string(x, i < length(xs) ? "," : "")
        length(line) + length(x) + 1 > width && (push!(lines, rstrip(line)); line = indent)
        line = string(line, line == indent ? "" : " ", x)
    end
    join(push!(lines, line), "\n")
end

function write_method(io, r::Ran)
    m, name = r.method, whole(text(r.method.name))
    println(io, "\n-- ", plainly(m))
    println(io, "abbrev ", r.name, " : S.Method")
    println(io, r.name, " = record {")
    println(io, "  sig = ", whole(r.sig), ";")
    println(io, "  name = ", name, "; home = ", home(m.module), "; generator = ", whole(r.generator), "; object = start ", r.object, "; table = none;")
    isempty(r.code) && return println(io, "  body = none }")
    println(io, "  body = some (record {")
    println(io, "    name = ", name, "; home = ", home(m.module), "; file = ", whole(r.file), "; nargs = ", Int(m.nargs), "; isva = ", m.isva, "; statics = ",
        whole(r.statics), ";")
    println(io, "    slots = [\n", filled(map(whole, r.slots), "      "), " ];")
    println(io, "    code = [")
    for (i, s) in enumerate(r.code)
        println(io, "      ", whole(s), i < length(r.code) ? "," : "", "  -- ", i)
    end
    println(io, "    ];")
    println(io, "    lines = [\n", filled(r.lines, "      "), " ] }) }")
end

function write_declarations(io, ds)
    println(io, "\n-- the declaration of a function's type: it has no field, and so one value")
    println(io, "abbrev a_function : Text → ℕ → S.Decl")
    println(io, "a_function name home = record {")
    println(io, "  name = name; home = home; params = []; super = some ", whole(ty(Function)), "; fields = []; types = []; consts = []; atomics = []; ",
        "kind = plain 0; builtin = none }")
    println(io, "\nabbrev a_builtin : Text → ℕ → Builtin → S.Decl")
    println(io, "a_builtin name home b = record (a_function name home) { super = some ", whole(ty(Core.Builtin)), "; builtin = some b }")
    a_list(io, "declarations", "S.Decl",
        [(d.term isa App ? whole(d.term) : record(d.term...), string(i - 1, " ", d.note)) for (i, d) in enumerate(ds)])
    a_list(io, "modules", "(Text × ℕ)",
        [(string("(", whole(text(nameof(m))), ", ", home(parentmodule(m)), ")"), string(i - 1, " ", m)) for (i, m) in enumerate(MODULES)])
end

# rc1 uses dt->hash for a primitive value, also exposed as objectid(T).
# A build hint applies to any value of these types, including unseen keys.
function primitive_ids_event()
    get(ENV, "NATIVE_IDS", "") == "1" || return Tuple{String,String}[]
    ts = (Bool, Char, Int8, Int16, Int32, Int64, UInt8, UInt16, UInt32, UInt64, Float16, Float32, Float64)
    rows = [(ty(t), sizeof(t), objectid(t)) for t in ts]
    [(whole(app("primitive_ids", rows)), "primitive type numbers for this build")]
end

function write_image(io, g)
    write_declarations(io, g.declarations)
    a_list(io, "objects", "(S.Ref × S.Obj)",
        [(string("(start ", o.start, ", record { type = ", whole(o.type), "; at = some ", o.at, "; bytes = ", o.bytes, "; cells = ", whole(o.cells), " })"), o.note)
         for o in sort(OBJECTS; by = o -> o.start)])
    foreach(r -> write_method(io, r), g.methods)
    aliases = any(r -> r.method.module === K.P && r.method.name === :alias_names, g.methods)
    a_list(io, "events", "S.Event", [
        [(whole(t), string(i - 1, " ", note)) for (i, (t, note)) in enumerate(g.meanings)];
        [("adds " * r.name, string(length(g.meanings) + i - 1)) for (i, r) in enumerate(g.methods)];
        primitive_ids_event();
        (aliases ?
            [(whole(app("alias_directory", text.(K.ALIAS_NAMES))), "initial candidate names for Base type aliases")] : Tuple{String,String}[]);
        inventory_event(g.inventory, length(g.declarations); aliases)])
    write_index(io, g.tree)
    a_list(io, "pub without_method", "Ty", [(whole(ty(tt)), string(i)) for (i, tt) in enumerate(g.without)])
    println(io, "\nabbrev pub image : S.Image")
    println(io, "image = record { heap = objects; defs = record { types = declarations; modules = modules; events = events } }")
end

"The named terms: texts first, a line each, and then types, their variables and the bytes of Strings."
function write_names(io)
    for texts in (true, false), x in NAMED
        stands(x) && (x.type == "Text") == texts || continue
        println(io, texts ? "" : "\n", "abbrev ", x.name, " : ", x.type, x.note == "" ? "" : "  -- " * in_comment(x.note), "\n", x.name, " = ", whole(x.term))
    end
end

"What to bring in: every name that stands outside a comment, and isn't one that a `=` defines."
function write_uses(io, written)
    words = Set(split(replace(written, r"(^|\s)--\s.*$"m => "", r"\S+ = " => ""), r"[\s(){};,]+"))
    foreach(T -> any(startswith(T * "."), words) && push!(words, T), ("Builtin", "Foreign"))
    println(io, "from Prim.Native.Nat use ℕ")
    println(io, "use julia.Rivals as Rv")
    for from in sort!(unique(["std.List"; collect(values(MODULE_OF))]); by = m -> (startswith(m, "julia"), m))
        from == "julia.State" && println(io, "use julia.State as S")
        brought = from == "std.List" ? ["List", "[]", "◌∷◌"] : sort!([n for (n, place) in MODULE_OF if place == from && n in words])
        isempty(brought) && continue
        line = string("from ", from, " use ", join(brought, ", "))
        println(io, length(line) <= 130 ? line : string("from ", from, " use\n", filled(brought, "    ")))
    end
end

"What the runs called, by kind."
function lent(g)
    called(kind) = sort!([String(w isa Symbol ? w : nameof(w)) for (k, w) in g.lent if k === kind])
    kinds = ["builtins" => called(:builtin), "intrinsics" => called(:intrinsic), "C functions" => called(:c_function), "C globals" => called(:c_global),
        "things that the toy left to rc1, so what they run isn't in here" => called(:handed_over)]
    filter(p -> !isempty(p[2]), kinds)
end

counts(g) = string(length(g.methods), " methods with ", sum(r -> length(r.code), g.methods; init = 0), " statements, ",
    length(g.declarations), " declarations, ", length(g.meanings), " bindings")

"Writes a module whose terms `body` writes, after what `about` says."
function write_module(path, about, body)
    body(devnull)
    n = 0
    while n < length(MODULES)       # the writing may have met modules after their list was written
        n += 1
        home(parentmodule(MODULES[n]))
        whole(text(nameof(MODULES[n])))
    end
    COUNTING[] = false
    written = sprint(write_names) * sprint(body)
    open(path, "w") do io
        about(io)
        println(io, """
            -- A text is written `'push!'`, a type as in Julia, and the number of a declaration with parameters `Ptr′`. `T#7` is the type variable T whose
            -- name is `start 7`, and `Vector#7` is Vector{T} for that T. In a name, `·` is a dot, `‚` a comma, and ⟨ ⟩ are braces.""")
        println(io, "-- Modules: ", join((string(i - 1, " ", m) for (i, m) in enumerate(MODULES)), ", "), ".")
        write_uses(io, written)
        println(io)
        print(io, written)
    end
end

"Writes an image: `about` says what it is, and `last` writes what stands after it."
write_file(path, g, about, last) = write_module(path, function (io)
        about(io)
        println(io, "-- In here: ", counts(g), ".")
        foreach(((what, names),) -> println(io, "-- The run calls these ", what, ":\n", filled(names, "--     ")), lent(g))
        isempty(g.left_out) || println(io, "-- Left out, since no run reads it, and the shapes have no place for it:")
        foreach(l -> println(io, "--     ", l), g.left_out)
        println(io, """
            --
            -- Statements, slots and static parameters count from 1; all else from 0, the numbers of fields too. In a list, the number after `--` is the
            -- line's own. `push!‹array·jl:9›` is the method that array.jl defines at line 9.""")
    end, io -> (write_image(io, g); last(io)))

function report(name, g, more)
    println(name, ": ", counts(g), ", ", more)
    foreach(((what, names),) -> println("  ", what, ": ", join(names, " ")), lent(g))
    println("  left out: ", isempty(g.left_out) ? "nothing" : join(g.left_out, "; "))
end

# ---- One program

function one(program, call, name)
    x = Meta.parse(call)
    x isa Expr && x.head === :call || error("not a call: ", call)
    p = Program(Core.eval(Main, x.args[1]), () -> Any[Core.eval(Main, a) for a in x.args[2:end]])
    begin_the_world()
    begin_with_the_known()
    start = starting_state()
    try_out!(p, start)
    p.note == "" || p.stops_at != "" || error("not judged: ", p.note)
    settle!([p], start)
    p.why == "" || error(p.why)

    callee, arguments = val(p.f), Any[val(a) for a in p.given()]
    check_start(start)
    g = gather([p], [callee, arguments])
    threw, answer = p.ended
    write_file(joinpath(HERE, "..", "src", name * ".antt"), g, function (io)
            println(io, "-- What `", call, "` runs in Julia $(VERSION), as data: `callee` and `arguments` go in, and `image` is what the run needs.")
            println(io, "-- Written by tools/export.jl from the program ", basename(program), ":")
            foreach(l -> println(io, "--     ", l), eachline(program))
            println(io, "-- rc1 ", threw ? "throws " : "answers ", shown(answer), !threw && plain(answer) ? string(", here `", whole(val(answer)), "`") : "",
                ". The toy kernel answers the same, after ", p.steps, " steps.")
        end, function (io)
            println(io, "\nabbrev pub callee : Val\ncallee = ", whole(callee))
            println(io, "\nabbrev pub arguments : List Val\narguments = ", whole(arguments))
        end)
    report(name, g, string(p.steps, " steps, ", threw ? "throws " : "answers ", shown(answer)))
end

# ---- Many programs in one image

include("paths.jl")

function isolated_entry()
    fs = tests()
    length(fs) == 1 && isempty(tests(r"^x\d+$")) || error("isolation requires exactly one test")
    f = only(fs)
    f isa Function && Base.issingletontype(typeof(f)) && which(f, Tuple{}).module === Main &&
        occursin(r"^t\d+$", String(nameof(f))) && getglobal(Main, nameof(f)) === f ||
        error("isolation needs a named test in Main")
    f
end

# Compare exact scalar values, including the type, and both byte streams.
# Do not compare display strings or silently discard exception fields.
function isolated_record((threw, x), wrote)
    threw && error("isolation cannot certify an exception")
    value = if x === nothing
        "nothing"
    elseif x isa Union{Bool,Base.BitInteger,Char,Float16,Float32,Float64}
        string(nameof(typeof(x)), "=", reinterpret(UNSIGNED[sizeof(x)], x))
    else
        error("unsupported result for isolation")
    end
    join((value, bytes2hex(wrote[1]), bytes2hex(wrote[2])), '\t')
end

function isolated_native(name, path)
    f = isolated_entry()
    String(nameof(f)) == name || error("different test in fresh Julia")
    plain_streams()
    yield()
    begin_the_world()
    ended, wrote = checked_run(natively, Program(f), starting_state())
    write(path, isolated_record(ended, wrote))
end

function compare_once(file, p)
    isempty(p.why) || error(p.why)
    isempty(p.stops_at) || error("isolation needs a complete run")
    expected = isolated_record(p.ended, p.wrote)
    mktempdir() do dir
        path, out, err = joinpath.(dir, ("answer", "out", "err"))
        cmd = `$(Base.julia_cmd()) --startup-file=no --threads=1 $ENTRY --isolated-native $file $(nameof(p.f)) $path`
        run(pipeline(cmd; stdout = out, stderr = err))
        filesize(out) == filesize(err) == 0 || error("fresh Julia wrote outside the captured call")
        isfile(path) && read(path, String) == expected || error("discovery disagrees with fresh Julia")
    end
end

function batch(file, outdir, mode = "")
    mode in ("", "--isolated") || error("unknown batch mode")
    isolated = mode == "--isolated"
    isolated && (haskey(ENV, "JUDGE_ANYWAY") || haskey(ENV, "UNTIL_UNWRITTEN") || get(ENV, "EXPORT_PATHS", "") == "1") &&
        error("isolation requires a complete run without additional probes")
    programs = isolated ? [Program(isolated_entry())] : [Program(f) for f in tests()]
    isempty(programs) && isempty(tests(r"^x\d+$")) && error(file, " defines no function of no argument that's called t and a number")
    source = readlines(file)
    plain_streams()
    filter!(writable, Base.atexit_hooks)       # without the one that ends the profiler's own task
    begin_the_world()
    begin_with_the_known()
    start = starting_state()
    foreach(programs) do p
        try_out!(p, start; isolated)
        p.why == "" && !p.ended[1] && !comparable(p.ended[2]) && (p.why = string("it answers an object, ", shown(p.ended[2])))
        p.why == "" && is_new(p.ended[1] || !(p.ended[2] isa Type) ? typeof(p.ended[2]) : p.ended[2]) && (p.why = "it ends with something of a type that it made")
    end
    doubtful(p) = !p.defines && p.why == "" && p.note != ""
    if isolated
        compare_once(file, only(programs))
    elseif any(p -> p.defines || doubtful(p), programs)
        endings = alone(file)
        for p in programs
            p.why == "" || continue         # it's left out already, and may have written nothing at all
            said, wrote = get(endings, string(nameof(p.f)), ("doesn't end", (UInt8[], UInt8[])))
            # Where the toy stopped early, there is no end to compare. But what it wrote until then has to be how rc1 begins
            agrees = p.stops_at == "" ? worldless(said) == worldless(ending(p.ended, p.wrote)) : all(map(startswith_bytes, wrote, p.wrote))
            # the toy may be the one that's wrong. Then rc1's end counts, and the row keeps the note
            doubtful(p) && !agrees && (p.why = string("not judged: ", p.note, ", and another rc1 ", said))
            p.defines && p.why == "" && !agrees && begin
                note = string("the toy ", p.stops_at == "" ? ending(p.ended, p.wrote) : string("writes ", map(String ∘ copy, p.wrote), " and stops at ", p.stops_at), ", and rc1 ", said)
                haskey(ENV, "JUDGE_ANYWAY") ? (p.note = note) : (p.why = "not judged: " * note)      # for a caller that has rc1's own answer
            end
        end
    end
    if !isolated
        settle!(programs, start)
        leaving = [Program(f) for f in tests(r"^x\d+$")]
        foreach(p -> try_leaving!(p, file, start), leaving)
        append!(programs, leaving)
    end

    kept, skipped = filter(p -> p.why == "", programs), filter(p -> p.why != "", programs)
    function said(p)
        whole_to_rc1 = [string(w isa Symbol ? w : nameof(w)) for (k, w) in p.trace.lent if k === :handed_over]
        from = which(p.f, Tuple{}).line
        to = startswith(source[from], "function ") ? something(findnext(==("end"), source, from), from) : from
        text = from == to ? source[from] : string(nameof(p.f), "()  ", join(map(strip, source[from+1:to-1]), "; "))
        string(strip(first(text, 200)), "    ", p.steps, " steps", isempty(whole_to_rc1) ? "" : string(", and rc1 did ", join(whole_to_rc1, ", ")), p.note == "" ? "" : string("; ", first(p.note, 200)))
    end
    bytes_of(xs) = isempty(xs) ? "[]" : string("(", join(map(Int, xs), " ∷ "), " ∷ [])")
    wrote(p) = string(bytes_of(p.wrote[1]), ", ", bytes_of(p.wrote[2]))
    calls = [(val(p.f), val(p.ended[2]), wrote(p), said(p)) for p in kept if !p.ended[1] && !(p.ended[2] isa K.Left)]
    exits = [(val(p.f), p.ended[2].status, wrote(p), said(p)) for p in kept if p.ended[2] isa K.Left]
    throws = [(val(p.f), what_threw(p.ended[2]), wrote(p), string(said(p), ", threw ", plainly(typeof(p.ended[2])))) for p in kept if p.ended[1]]
    get(ENV, "EXPORT_PATHS", "") == "1" && follow_paths!(kept)
    # These are input for the host, apart from what's expected. The trees and the lowered statements are objects of this image.
    lowerings = [(val(p.f), home(m), edition, val(reply), nameof(p.f)) for p in kept for (m, edition, reply) in get(LOWERINGS, p.f, ())]
    g = gather(kept, Any[x for c in [calls; throws; exits; [(l[1], l[4]) for l in lowerings]] for x in c[1:2]])
    isolated && check_start(start)

    name = string(join(uppercasefirst.(split(first(splitext(basename(file))), r"[^A-Za-z0-9]+"))), "Image")
    reasons = [string(nameof(p.f), ": ", p.why) for p in skipped]
    pairs(xs) = [(string("(", whole(a), ", ", whole(b), ", ", w, ")"), string(i - 1, " ", note)) for (i, (a, b, w, note)) in enumerate(xs)]
    write_file(joinpath(outdir, name * ".antt"), g, function (io)
            println(io, "-- Small programs and how they end in Julia $(VERSION), as data: `image` is what all of them need. `calls` has each function with")
            println(io, "-- its answer, `throws` each that throws, with the exception, where a gap is what can't be compared, and `leavers` each that leaves, with its status. Then what it writes to the")
            println(io, "-- streams 1 and 2. None takes an argument. The steps are the toy's. `without_method` are the calls for which rc1 has no method.")
            println(io, "-- Written by tools/export.jl --batch from ", basename(file), ": ", length(calls), " calls and ", length(throws), " throws.")
            isolated && println(io, "-- One discovery. A fresh Julia matched the scalar result and both captured streams.")
            for x in SETUP
                println(io, "-- Loaded by Julia before the run: ", escape_string(ScriptSetup.summary_of(x)))
            end
            isempty(skipped) || println(io, "-- Programs that are left out:")
            foreach(l -> println(io, "--     ", l), reasons)
        end, function (io)
            a_list(io, "pub calls", "(Val × Val × List ℕ × List ℕ)", pairs(calls))
            a_list(io, "pub throws", "(Val × Val × List ℕ × List ℕ)", pairs(throws))
            a_list(io, "pub leavers", "(Val × ℕ × List ℕ × List ℕ)", pairs(exits))
            isempty(lowerings) || a_list(io, "pub lowerings", "(Val × ℕ × ℕ × Val)", [
                ("($(whole(f)), $m, $edition, $(whole(v)))", string("for ", name)) for (f, m, edition, v, name) in lowerings])
        end)
    report(name, g, string(length(calls), " calls, ", length(throws), " throws, ", isempty(exits) ? "" : string(length(exits), " exits, "), length(skipped), " programs left out"))
    foreach(l -> println("  ", l), reasons)
end

function main(args...)
    WALK_WORLD[] = Base.get_world_counter()  # Also after loading a precompiled exporter.
    program = args[startswith(args[1], "--") ? 2 : 1]
    # a program's own name is all that the image says of where it lies
    Base.include_string(DRIVER_HOST, read(program, String), basename(program))
    DRIVER_HOST === Main && leave_main()
    args[1] == "--isolated-native" && return Base.invokelatest(isolated_native, args[3], args[4])
    args[1] == "--alone" && return Base.invokelatest(run_alone)
    args[1] == "--leave" && return Base.invokelatest(run_leaving, args[3])
    args[1] == "--batch" ? Base.invokelatest(batch, args[2:end]...) : Base.invokelatest(one, args...)
    nothing
end

end

# tools/questions.jl brings this file in for its terms
abspath(PROGRAM_FILE) == @__FILE__() && Export.main(ARGS...)
