# Writes crates/verne/types/src/builtins.rt: Julia's builtin nominal types for M6's Stage A (#25), as
# Julia itself declares them: each one's name, supertype, flags and size.
#
#   tools/shell/julia_probe.sh tools/julia/builtin_types.jl
#
# Run it under the reference Julia (tools/reference_julia) only, and check the result in.

include(joinpath(@__DIR__, "gen_common.jl"))

# The declarations, each after its supertype, so that a supertype's index is always less. `Any` is
# a node of its own, not one of these.
const TYPES = [Number, Real, Integer, Signed, Unsigned, AbstractFloat, Bool,
    Int8, Int16, Int32, Int64, Int128, UInt8, UInt16, UInt32, UInt64, UInt128,
    Float16, Float32, Float64, Nothing, Core.AnyType, DataType, Union, UnionAll, Core.TypeofBottom, Core.TypeEq,
    # M7 (#652): functions' supertypes, and `UnitRange{Int64}` with its supertypes, each instantiation
    # a declaration of its own (Stage A has no type parameters).
    Function, Core.Builtin, AbstractVector{Int64}, AbstractRange{Int64}, OrdinalRange{Int64, Int64},
    AbstractUnitRange{Int64}, UnitRange{Int64},
    # M7 (#655): the kind of a type value's lookup type, `Core.TypeEgal{T}`.
    Core.TypeEgal,
    # M7 (#740): a symbol value's type.
    Symbol,
    # #744: strings and characters as values, each after its supertype.
    AbstractString, String, AbstractChar, Char,
    # #2199: `strip`'s and `chop`'s result, a view of a `String`.
    SubString{String},
    # #2352: a module's type, `typeof(Main)`.
    Module,
    # #2585: a type variable's type, `typeof(TypeVar(:T))`, and a value a program calls.
    TypeVar,
    # #1450: the integers and floats of any size, `Base.GMP`'s and `Base.MPFR`'s.
    BigInt, BigFloat,
    # #2058: the type of `Core.CPU`, the address space in `Memory{T}`'s `GenericMemory{:not_atomic, T, Core.CPU}`.
    Core.AddrSpace{Core},
    # #1446: quoted code as values, Core's `Expr` (mutable), `QuoteNode` and `LineNumberNode`. Their fields are
    # listed by hand in types' `builtin_fields` (checked below against Julia's own).
    Expr, QuoteNode, LineNumberNode]

# #1446: the builtins with fields, as types' `builtin_fields` and `builtin_ftypes` list them. A field whose type
# Stage A can't name yet (`Vector{Any}`, `Union{Nothing, Symbol}`) ends the listed types.
const FIELDS = Dict(Expr => ((:head, :args), (Symbol,)), QuoteNode => ((:value,), (Any,)),
    LineNumberNode => ((:line, :file), (Int64,)))
for (T, (fs, ts)) in FIELDS
    fieldnames(T) == fs || error("$T's fields are $(fieldnames(T)), not $fs: change types' builtin_fields")
    collect(fieldtypes(T))[1:length(ts)] == collect(ts) || error("$T's field types are $(fieldtypes(T)): change builtin_ftypes")
end

const NO_SUPER = 65535
index(T) = (i = findfirst(==(T), TYPES); i === nothing ? error("$T isn't declared before its subtypes") : i - 1)
# A parametric instantiation is named as Julia prints it (`AbstractVector{Int64}`), any other type by its
# name, without `Core.` (flag 16 says to print it: `AddrSpace{Core}`).
name(T) = isempty(T.parameters) ? string(nameof(T)) : chopprefix(repr(T), "Core.")
sup(T) = supertype(T) === Any ? NO_SUPER : index(supertype(T))
# Bit 0: abstract. Bit 1: primitive. Bit 2: mutable. Bit 3: isbits. Bit 4: Julia prints it with
# `Core.` first (it isn't visible from Main, as `Core.AnyType` isn't).
flags(T) = Int(isabstracttype(T)) | Int(isprimitivetype(T)) << 1 | Int(ismutabletype(T)) << 2 | Int(isbitstype(T)) << 3 |
    Int(startswith(repr(T), "Core.")) << 4
# A constant's name: the type's name in capitals, its parameters joined by `_` (`ABSTRACTVECTOR_INT64`).
constname(T) = uppercase(join([string(nameof(T)); [string(p) for p in T.parameters]], "_"))
# A concrete bits type's size (a primitive's, `Nothing`'s 0, `UnitRange{Int64}`'s 16); 0 for the rest.
size(T) = isconcretetype(T) && isbitstype(T) ? sizeof(T) : 0

for (i, T) in enumerate(TYPES)
    s = sup(T)
    s == NO_SUPER || s < i - 1 || error("$T's supertype comes after it")
end

# M9 (#1224): a parametric instantiation is an instance of its type name (Julia's `TypeName`, which an
# alias shares: `AbstractVector{Int64}` is `AbstractArray{Int64, 1}`), with its parameters. A type name
# isn't a declaration: it is in a table of its own. A parameter is a declared type (kind 0, its
# declaration's index), an `Int` (kind 1), a `Bool` (kind 2) or a module (kind 3, #2058: its index in
# `PARAM_MODULES`); a builtin instance has at most two.
const NO_WRAPPER = 65535
# Type names that no builtin declaration instantiates, but that are needed as type names (#2044):
# `NamedTuple`, whose instances are made at run time, Core's `DenseArray` and `Array` (#2058), which
# only aliases instantiate, Core's abstract `Ref`, and Core's `GenericMemory` and `GenericMemoryRef`
# (#2058, `Memory{T}`'s and `MemoryRef{T}`'s type names). Then type names placed
# last (#2058: `AddrSpace`, which `Core.AddrSpace{Core}` instantiates; #2607: Base's `Val`, whose
# instances are made here with no fields, as rc1 declares it; #3380: Core's `Ptr`, a primitive type name
# whose instances are made here, 8 bytes each), so that adding one leaves the others' indices as they are.
const EXTRA_TYPENAMES = [Base.unwrap_unionall(NamedTuple).name, DenseArray.body.body.name, Array.body.body.name, Ref.body.name,
    GenericMemory.body.body.body.name, GenericMemoryRef.body.body.body.name]
const LATE_TYPENAMES = [Base.unwrap_unionall(Core.AddrSpace).name, Val.body.name, Ptr.body.name]
const TYPENAMES = unique([[T.name for T in TYPES if T isa DataType && !isempty(T.parameters) && !(T.name in LATE_TYPENAMES)];
    EXTRA_TYPENAMES; LATE_TYPENAMES])
wrapper(T) = T isa DataType && !isempty(T.parameters) ? findfirst(==(T.name), TYPENAMES) - 1 : NO_WRAPPER
params(T) = T isa DataType ? collect(T.parameters) : []
# The modules that are builtin instances' parameters (#2058), each by its hash (`objectid`, Julia's
# `m->hash`) and its name as `print` writes it.
const PARAM_MODULES = unique([p for T in TYPES for p in params(T) if p isa Module])
function param(p)
    p isa Type && return (0, index(p))
    p isa Bool && return (2, Int(p))
    p isa Int && 0 <= p < 2^32 && return (1, p)
    p isa Module && return (3, findfirst(==(p), PARAM_MODULES) - 1)
    error("a builtin instance's parameter $p isn't a declared type, a small Int, a Bool or a module")
end
for T in TYPES
    length(params(T)) <= 2 || error("$T has more than two parameters: widen the tables")
end
pcount(T) = length(params(T))
pcol(T, j, part) = pcount(T) >= j ? param(params(T)[j])[part] : 0
tnames = [string(t.name) for t in TYPENAMES]
tstarts = cumsum([0; length.(codeunits.(tnames))])[1:end-1]
tbytes = isempty(tnames) ? UInt8[] : reduce(vcat, [collect(codeunits(n)) for n in tnames])

# M9 (#1610): each declaration's type name's module, by its index in the build-id table
# (tools/julia/build_ids.jl writes it from the same `type_modules()`), and whether `jl_init_types` made the
# type name, so that its hash reads build id 0 (src/datatype.c:85). Julia's own `jl_new_typename_in`
# decides it: a fresh type name of the same symbol with no module has the same hash exactly when
# `jl_init_types` made it, and one in its module exactly when not.
include(joinpath(@__DIR__, "type_modules.jl"))
const TYPE_MODULES = type_modules()
fresh_hash(name) = ccall(:jl_new_typename_in, Any, (Any, Ptr{Cvoid}, Cint, Cint), name, C_NULL, 0, 0).hash
fresh_hash(name, m) = ccall(:jl_new_typename_in, Any, (Any, Any, Cint, Cint), name, m, 0, 0).hash
function tn_init(tn)
    i = tn.hash == fresh_hash(tn.name)
    m = tn.hash == fresh_hash(tn.name, tn.module)
    i ⊻ m || error("$(tn.name)'s hash is neither from build id 0 nor from its module's")
    Int(i)
end
function tn_module(tn)
    k = findfirst(==(tn.module), TYPE_MODULES)
    k === nothing && error("$(tn.module) isn't in the build-id table")
    k - 1
end

# M9 (#1377): each type name's module, for the order of a union's members (`datatype_name_cmp` compares
# modules first, by their own names: `Union{Int64, UnitRange{Int64}}`'s members are `UnitRange{Int64}`,
# `Base`'s, then `Int64`, `Core`'s). A declaration that is no instance has a module too (#1450: `BigInt`'s
# is `GMP`, `BigFloat`'s `MPFR`; the others are `Core`'s), in `DECL_MODULES`.
tmodule(T) = string(nameof(Base.unwrap_unionall(T).name.module))
mnames = sort(unique([[tmodule(t.wrapper) for t in TYPENAMES]; [tmodule(T) for T in TYPES]]))
mstarts = cumsum([0; length.(codeunits.(mnames))])[1:end-1]
mbytes = isempty(mnames) ? UInt8[] : reduce(vcat, [collect(codeunits(n)) for n in mnames])
tmodules = [findfirst(==(tmodule(t.wrapper)), mnames) - 1 for t in TYPENAMES]
dmodules = [findfirst(==(tmodule(T)), mnames) - 1 for T in TYPES]

# M9 (#1227): each type name's own parameters, as its wrapper binds them (`T.name.wrapper`), for printing
# a `UnionAll` (`show_typeparams` drops a trailing variable with the wrapper's own bounds). A bound is
# coded 0 for `Union{}`, 1 for `Any`, 2 + `d` for declaration `d`, and `BOUND_TUPLE` for `Tuple`
# (`NamedTuple`'s `T<:Tuple`, #2044).
const BOUND_TUPLE = 65535
function bound_code(b)
    b === Union{} && return 0
    b === Any && return 1
    b === Tuple && return BOUND_TUPLE
    b isa DataType && isempty(b.parameters) && return 2 + index(b)
    error("a type name's parameter has the bound $b, which the tables can't code")
end
tparams(t) = collect(Base.unwrap_unionall(t.wrapper).parameters)
tpcounts = [length(tparams(t)) for t in TYPENAMES]
tpstarts = cumsum([0; tpcounts])[1:end-1]
tplbs = [bound_code(v.lb) for t in TYPENAMES for v in tparams(t)]
tpubs = [bound_code(v.ub) for t in TYPENAMES for v in tparams(t)]

# M9 (#1224, 4b): each type name's supertype, as its wrapper declares it, for `instantiate`: either
# another type name, which must come earlier, applied to arguments, or a declared type
# (`TYPENAME_SUPER_WRAPPERS[w]` is `NO_WRAPPER`, and `TYPENAME_SUPER_DECLS[w]` holds its index, or
# `NO_SUPER` for `Any`). An argument is the type name's own parameter `i` (kind 0, value `i`), an `Int`
# (kind 1), a `Bool` (kind 2) or a declared type (kind 3, its index).
function super_arg(p, vars)
    i = findfirst(v -> v === p, vars)
    i !== nothing && return (0, i - 1)
    p isa Bool && return (2, Int(p))
    p isa Int && 0 <= p < 2^32 && return (1, p)
    p isa DataType && isempty(p.parameters) && return (3, index(p))
    error("a supertype's argument $p isn't a parameter, a small Int, a Bool or a declared type")
end
function super_row(t)
    b = Base.unwrap_unionall(t.wrapper)
    s = supertype(b)
    if s isa DataType && !isempty(s.parameters)
        k = findfirst(==(s.name), TYPENAMES)
        k === nothing && error("$(t.name)'s supertype $s has a type name the tables don't hold")
        k < findfirst(==(t), TYPENAMES) || error("$(t.name)'s supertype's type name comes after it")
        return (k - 1, NO_SUPER, [super_arg(p, collect(b.parameters)) for p in s.parameters])
    end
    (NO_WRAPPER, s === Any ? NO_SUPER : index(s), Tuple{Int, Int}[])
end
const SUPER_ROWS = [super_row(t) for t in TYPENAMES]
tscounts = [length(r[3]) for r in SUPER_ROWS]
tsstarts = cumsum([0; tscounts])[1:end-1]

# M9 (#1225): the aliases Julia prints a type name's instances by (`AbstractVector{Int64}` for
# `AbstractArray{Int64, 1}`, as rc1's `show_typealias` finds them among Base's bindings): a binding of Base
# or Core whose value is `W{…} where …`, for a builtin type name `W`, with some parameters fixed and the
# others its unbounded variables in their order. A fixed parameter (#2058) is a small `Int`, a `Bool`, a
# symbol or a bits value of a declared type (`Memory{T}` is `GenericMemory{:not_atomic, T, Core.CPU}`).
# Other aliases (a fixed type, bounds) aren't needed by any builtin instance yet, and are refused here,
# not dropped silently. A binding that Core and Base both hold is one alias, found first in Base.
const NO_BYTES = UInt8[]
function fix_code(p)
    p isa Bool && return (2, Int(p), NO_BYTES)
    p isa Int && 0 <= p < 2^32 && return (1, p, NO_BYTES)
    p isa Symbol && return (4, 0, collect(codeunits(string(p))))
    p isa Type && return nothing
    isbits(p) && isprimitivetype(typeof(p)) && findfirst(==(typeof(p)), TYPES) !== nothing &&
        return (5, index(typeof(p)), collect(reinterpret(UInt8, [p])))
    nothing
end
function alias_rows()
    rows = Tuple{String, Int, Vector{Tuple{Int, Int, Int, Vector{UInt8}}}}[]
    seen = Any[]
    for mod in (Base, Core), s in sort(names(mod))
        isdefined(mod, s) || continue
        v = getglobal(mod, s)
        v isa UnionAll || continue
        any(x -> x === v, seen) && continue
        b = Base.unwrap_unionall(v)
        b isa DataType || continue
        k = findfirst(==(b.name), TYPENAMES)
        (k === nothing || v === b.name.wrapper) && continue
        push!(seen, v)
        vars = TypeVar[]
        x = v
        while x isa UnionAll
            push!(vars, x.var)
            x = x.body
        end
        fixed = [(j - 1, fix_code(p)) for (j, p) in enumerate(b.parameters) if !(p isa TypeVar)]
        frees = [p for p in b.parameters if p isa TypeVar]
        simple = !isempty(fixed) && all(f -> f[2] !== nothing, fixed) && frees == vars &&
            all(t -> t.lb === Union{} && t.ub === Any, vars)
        simple || error("alias $mod.$s = $v isn't one this table can hold: widen it")
        push!(rows, (string(s), k - 1, [(j, c...) for (j, c) in fixed]))
    end
    length(unique([r[2:3] for r in rows])) == length(rows) || error("two aliases print the same instances")
    rows
end
const ALIASES = alias_rows()

# M9 (#1225): Julia's operators, for `show_quoted_sym`, which writes a `Symbol` that is one as `:+`. The
# parser's `operator?` (`Base.Meta._isoperator`) holds a symbol to be one if it is in its list, or if
# the part before its first suffix character (`jl_op_suffix_char`: primes, sub- and superscripts) is
# one that takes a suffix. The list isn't reachable from Julia, so it is found here by asking
# `_isoperator` about candidates: each character of a symbol or punctuation category, ASCII
# punctuation runs of up to four, JuliaSyntax's own operator strings, a character with `=`, `%` or `%=`
# after it, and each of these after a `.`. Each row is an operator with no suffix character, and
# whether it takes one (`_isoperator` of it and a prime). The rule this table gives is checked against
# `_isoperator` on every candidate, alone and with suffixes.
opsuffix(c) = ccall(:jl_op_suffix_char, Cint, (UInt32,), UInt32(c)) != 0
isop(s) = Base.Meta._isoperator(Symbol(s))
ascii_strings(n, chars) = n == 0 ? [""] : [c * s for c in chars for s in ascii_strings(n - 1, chars)]
function operator_rows()
    U = Base.Unicode
    cats = (U.UTF8PROC_CATEGORY_SM, U.UTF8PROC_CATEGORY_SO, U.UTF8PROC_CATEGORY_SK, U.UTF8PROC_CATEGORY_SC,
        U.UTF8PROC_CATEGORY_PC, U.UTF8PROC_CATEGORY_PD, U.UTF8PROC_CATEGORY_PS, U.UTF8PROC_CATEGORY_PE,
        U.UTF8PROC_CATEGORY_PI, U.UTF8PROC_CATEGORY_PF, U.UTF8PROC_CATEGORY_PO)
    singles = String[]
    for p in 1:0x10ffff
        0xd800 <= p <= 0xdfff && continue
        c = Char(p)
        (isascii(c) || U.category_code(c) in cats) && isop(string(c)) && push!(singles, string(c))
    end
    cands = Set{String}(singles)
    for n in 2:4, s in ascii_strings(n, [string(c) for c in "!\$%&*+-./:<=>?\\^|~'"])
        push!(cands, s)
    end
    src = joinpath(Sys.BINDIR, "..", "share", "julia", "JuliaSyntax", "src", "julia")
    for f in ("kinds.jl", "tokenize.jl"), m in eachmatch(r"\"((?:[^\"\\]|\\.)+)\"", read(joinpath(src, f), String))
        t = try unescape_string(m.captures[1]) catch; continue end
        isvalid(t) && 2 <= length(t) <= 5 && !occursin('\0', t) && push!(cands, t)
    end
    for u in singles, t in ("=", "%", "%=")
        push!(cands, u * t)
    end
    for t in collect(cands)
        push!(cands, "." * t)
    end
    ops = sort!([t for t in cands if isop(t) && !any(opsuffix, collect(t))])
    rows = [(t, isop(t * "′")) for t in ops]
    table = Dict(rows)
    function rule(t)
        haskey(table, t) && return true
        k = findfirst(opsuffix, t)
        k === nothing || k == 1 ? false : get(table, t[1:prevind(t, k)], false)
    end
    for t in cands, x in ("", "′", "₁x", "′′", "x", "²")
        rule(t * x) == isop(t * x) || error("the operator rule and `_isoperator` differ on $(repr(t * x))")
    end
    rows
end
const OPERATORS = operator_rows()
onames = [r[1] for r in OPERATORS]
ostarts = cumsum([0; length.(codeunits.(onames))])[1:end-1]
obytes = reduce(vcat, [collect(codeunits(n)) for n in onames])
anames = [r[1] for r in ALIASES]
astarts = cumsum([0; length.(codeunits.(anames))])[1:end-1]
abytes = isempty(anames) ? UInt8[] : reduce(vcat, [collect(codeunits(n)) for n in anames])
afcounts = [length(r[3]) for r in ALIASES]
afstarts = cumsum([0; afcounts])[1:end-1]
afixes = reduce(vcat, [r[3] for r in ALIASES])
afbstarts = cumsum([0; [length(f[4]) for f in afixes]])[1:end-1]
afbytes = reduce(vcat, [f[4] for f in afixes]; init = UInt8[])

names = [name(T) for T in TYPES]
starts = cumsum([0; length.(codeunits.(names))])[1:end-1]
bytes = reduce(vcat, [collect(codeunits(n)) for n in names])

io = IOBuffer()
println(io, """
//! Julia's builtin nominal types (#25), as Julia $(VERSION) declares them. Generated by
//! tools/julia/builtin_types.jl: don't edit it by hand. Declaration `i`'s name is `NAME_LENS[i]` bytes of
//! `NAMES` from `NAME_STARTS[i]`; its supertype is `SUPERS[i]`, a lesser index, or `NO_SUPER` for
//! `Any`; `FLAGS[i]` holds abstract (1), primitive (2), mutable (4) and isbits (8); `SIZES[i]` is a
//! primitive type's size in bytes (`Nothing`'s is 0). An instance of an applied type (#1224) names its
//! type name, `WRAPPERS[i]` (`NO_WRAPPER_INDEX` for any other), an index into the type names'
//! `TYPENAME_NAMES` tables, and its `PARAM_COUNTS[i]` parameters (at most two): each a kind (0, a
//! declared type; 1, an `Int`; 2, a `Bool`; 3, a module of `PARAM_MODULE_HASHES`) and a value.
""")
table(name, xs) = println(io, "pub const $name: [u32; $(length(xs))] = [", join(xs, ", "), "];\n")
println(io, "/// The supertype of a declaration whose supertype is `Any`.\npub const NO_SUPER: u32 = $NO_SUPER;\n")
println(io, "/// How many builtin declarations there are.\npub const COUNT: usize = $(length(TYPES));\n")
table("NAMES", bytes); table("NAME_STARTS", starts); table("NAME_LENS", length.(codeunits.(names)))
table("SUPERS", sup.(TYPES)); table("FLAGS", flags.(TYPES)); table("SIZES", size.(TYPES))
println(io, "/// The wrapper of a declaration that is no instance of an applied type.\npub const NO_WRAPPER_INDEX: u32 = $NO_WRAPPER;\n")
table("WRAPPERS", wrapper.(TYPES)); table("PARAM_COUNTS", pcount.(TYPES))
table("PARAM1_KINDS", [pcol(T, 1, 1) for T in TYPES]); table("PARAM1_VALUES", [pcol(T, 1, 2) for T in TYPES])
table("PARAM2_KINDS", [pcol(T, 2, 1) for T in TYPES]); table("PARAM2_VALUES", [pcol(T, 2, 2) for T in TYPES])
pmnames = [string(m) for m in PARAM_MODULES]
println(io, "/// The modules that are parameters (kind 3, #2058): module `m`'s hash is `PARAM_MODULE_HASHES[m]` (Julia's\n/// `m->hash`, its `objectid`), and its name `PARAM_MODULE_LENS[m]` bytes of `PARAM_MODULE_NAMES` from\n/// `PARAM_MODULE_STARTS[m]`, as `print` writes it.")
println(io, "pub const PARAM_MODULE_HASHES: [u64; $(length(PARAM_MODULES))] = [", join(objectid.(PARAM_MODULES), ", "), "];\n")
table("PARAM_MODULE_NAMES", reduce(vcat, [collect(codeunits(n)) for n in pmnames]; init = UInt8[]))
table("PARAM_MODULE_STARTS", cumsum([0; length.(codeunits.(pmnames))])[1:end-1]); table("PARAM_MODULE_LENS", length.(codeunits.(pmnames)))
println(io, "/// How many builtin type names there are.\npub const TYPENAME_COUNT: usize = $(length(TYPENAMES));\n")
table("TYPENAME_NAMES", tbytes); table("TYPENAME_STARTS", tstarts); table("TYPENAME_LENS", length.(codeunits.(tnames)))
println(io, "/// Type name `w`'s module (#1377): `TYPENAME_MODULES[w]` indexes the module names, each `MODULE_LENS[m]` bytes\n/// of `MODULE_NAMES` from `MODULE_STARTS[m]`.")
table("TYPENAME_MODULES", tmodules); table("MODULE_NAMES", mbytes); table("MODULE_STARTS", mstarts); table("MODULE_LENS", length.(codeunits.(mnames)))
println(io, "/// Declaration `i`'s module (#1450), `DECL_MODULES[i]`, indexing the same module names: what\n/// `datatype_name_cmp` reads of a declaration that is no instance (`GMP` for `BigInt`, `Core` for `Int64`).")
table("DECL_MODULES", dmodules)
println(io, "/// Declaration `i`'s type name's module (#1610), `NAME_MODULES[i]`, an index into `build_ids`' table, and\n/// `NAME_INITS[i]`, 1 when `jl_init_types` made the type name (its hash reads build id 0); `TYPENAME_NAME_MODULES[w]`\n/// and `TYPENAME_INITS[w]` are type name `w`'s.")
table("NAME_MODULES", [tn_module(Base.typename(T)) for T in TYPES]); table("NAME_INITS", [tn_init(Base.typename(T)) for T in TYPES])
table("TYPENAME_NAME_MODULES", tn_module.(TYPENAMES)); table("TYPENAME_INITS", tn_init.(TYPENAMES))
println(io, "/// The bound code of `Tuple` (`Tuple{Vararg{Any}}`), `NamedTuple`'s `T<:Tuple` (#2044).\npub const BOUND_TUPLE: u32 = $BOUND_TUPLE;\n")
println(io, "/// Type name `w`'s own parameters (#1227), as its wrapper binds them: `TYPENAME_PARAM_COUNTS[w]` of them\n/// from `TYPENAME_PARAM_STARTS[w]` in `TYPENAME_PARAM_LBS` and `TYPENAME_PARAM_UBS`, each bound coded 0 for\n/// `Union{}`, 1 for `Any`, 2 + `d` for declaration `d`, and `BOUND_TUPLE` for `Tuple`.")
table("TYPENAME_PARAM_STARTS", tpstarts); table("TYPENAME_PARAM_COUNTS", tpcounts)
table("TYPENAME_PARAM_LBS", tplbs); table("TYPENAME_PARAM_UBS", tpubs)
println(io, "/// Type name `w`'s supertype (#1224): type name `TYPENAME_SUPER_WRAPPERS[w]` applied to\n/// `TYPENAME_SUPER_COUNTS[w]` arguments from `TYPENAME_SUPER_STARTS[w]` in `TYPENAME_SUPER_KINDS` and\n/// `TYPENAME_SUPER_VALUES` (kind 0, the type name's own parameter `value`; 1, an `Int`; 2, a `Bool`; 3, a\n/// declared type); or, where the wrapper is `NO_WRAPPER_INDEX`, declaration `TYPENAME_SUPER_DECLS[w]`\n/// (`NO_SUPER` for `Any`).")
println(io, "/// Type name `w`'s flags (#1224), as `FLAGS` codes them, of its wrapper's body: an instance of an abstract\n/// type name is abstract, and one of a primitive type name is isbits (#3380: `Ptr{T}`, whatever `T` is).\n/// Every concrete `Val{T}` is also isbits. Its parameter adds no field (#3604).\n/// `TYPENAME_SIZES[w]` is an instance's size in bytes: a primitive type name's (`Ptr`'s 8), 0 for the rest.")
tbody(t) = Base.unwrap_unionall(t.wrapper)
fcount(T) = something(Base.fieldcount_noerror(T), 0)
table("TYPENAME_FLAGS", [flags(tbody(t)) | ((isprimitivetype(tbody(t)) || t.wrapper === Val) ? 8 : 0) for t in TYPENAMES])
table("TYPENAME_SIZES", [isprimitivetype(tbody(t)) ? sizeof(tbody(t)) : 0 for t in TYPENAMES])
println(io, "/// How many fields Julia gives declaration `i`, `FIELD_COUNTS[i]`, and an instance of type name `w`,\n/// `TYPENAME_FIELD_COUNTS[w]`: 0 where the type has no definite count (an abstract type, `NamedTuple`). A\n/// declaration may list fewer (`builtin_fields`), and then the others aren't modelled (#4508).")
table("FIELD_COUNTS", fcount.(TYPES)); table("TYPENAME_FIELD_COUNTS", [fcount(tbody(t)) for t in TYPENAMES])
table("TYPENAME_SUPER_WRAPPERS", [r[1] for r in SUPER_ROWS]); table("TYPENAME_SUPER_DECLS", [r[2] for r in SUPER_ROWS])
table("TYPENAME_SUPER_STARTS", tsstarts); table("TYPENAME_SUPER_COUNTS", tscounts)
table("TYPENAME_SUPER_KINDS", [a[1] for r in SUPER_ROWS for a in r[3]]); table("TYPENAME_SUPER_VALUES", [a[2] for r in SUPER_ROWS for a in r[3]])
println(io, "/// How many aliases print builtin type names' instances (#1225): alias `a` is named by `ALIAS_NAMES`, and\n/// stands for type name `ALIAS_WRAPPERS[a]` with the parameters that its rows fix, its other parameters in\n/// order.\npub const ALIAS_COUNT: usize = $(length(ALIASES));\n")
table("ALIAS_NAMES", abytes); table("ALIAS_STARTS", astarts); table("ALIAS_LENS", length.(codeunits.(anames)))
table("ALIAS_WRAPPERS", [r[2] for r in ALIASES])
println(io, "/// Alias `a`'s fixed parameters (#2058): `ALIAS_FIX_COUNTS[a]` rows from `ALIAS_FIX_STARTS[a]`. Row `k` fixes\n/// parameter `ALIAS_FIX_POSITIONS[k]` to a value of kind `ALIAS_FIX_KINDS[k]`: 1, the `Int` `ALIAS_FIX_VALUES[k]`;\n/// 2, the `Bool` (1 for `true`); 4, the symbol of `ALIAS_FIX_LENS[k]` bytes of `ALIAS_FIX_BYTES` from\n/// `ALIAS_FIX_BYTE_STARTS[k]`; 5, the bits value of declaration `ALIAS_FIX_VALUES[k]` with those bytes.")
table("ALIAS_FIX_STARTS", afstarts); table("ALIAS_FIX_COUNTS", afcounts)
table("ALIAS_FIX_POSITIONS", [f[1] for f in afixes]); table("ALIAS_FIX_KINDS", [f[2] for f in afixes]); table("ALIAS_FIX_VALUES", [f[3] for f in afixes])
table("ALIAS_FIX_BYTE_STARTS", afbstarts); table("ALIAS_FIX_LENS", [length(f[4]) for f in afixes]); table("ALIAS_FIX_BYTES", afbytes)
println(io, "/// How many of Julia's operators there are (#1225, `show_quoted_sym`): operator `k` is `OPERATOR_LENS[k]` bytes of\n/// `OPERATOR_NAMES` from `OPERATOR_STARTS[k]`, with no suffix character; `OPERATOR_SUFFIXED[k]` is 1 when it\n/// takes one, so that it and a suffix character (and anything after) is an operator too.\npub const OPERATOR_COUNT: usize = $(length(OPERATORS));\n")
table("OPERATOR_NAMES", obytes); table("OPERATOR_STARTS", ostarts); table("OPERATOR_LENS", length.(codeunits.(onames)))
table("OPERATOR_SUFFIXED", [Int(r[2]) for r in OPERATORS])
for (i, t) in enumerate(TYPENAMES)
    println(io, "/// The type name `$(t.name)`.\npub const TYPENAME_$(uppercase(string(t.name))): u32 = $(i - 1);\n")
end
for (i, T) in enumerate(TYPES)
    println(io, "/// `$(name(T))`'s declaration.\npub const $(constname(T)): u32 = $(i - 1);\n")
end
write(joinpath(ROOT, crate_path("types"), "src", "builtins.rt"), take!(io))
println("$(length(TYPES)) builtin types, $(length(OPERATORS)) operators")
