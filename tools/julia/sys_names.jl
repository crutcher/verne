# Writes crates/verne/eval/src/sys_names.rt: Base's submodules that Verne makes (#2845), and Core.IR and Core.Intrinsics (#3183), as the reference Julia's sysimage
# has them, with what each exports and which of its names are Base's own bindings (`Base.Iterators.zip ===
# Base.zip`). `eval::modules::sys_modules` makes them after Base's source has run; a name of one that
# isn't Base's is refused, never called undefined.
#
#   tools/shell/julia_probe.sh tools/julia/sys_names.jl
#
# Run it under the reference Julia (tools/reference_julia) only, and check the result in.

include(joinpath(@__DIR__, "gen_common.jl"))
include(joinpath(@__DIR__, "type_modules.jl"))

# The submodules, by path under Base, each after its parent: the most named first (#2845's survey: the
# stdlib's and Base's `using`/`import` lines, and the julia_tests programs they block).
const PATHS = [
    "Ryu", "Iterators", "Meta", "Checked", "Experimental", "MathConstants", "Broadcast", "Order", "Math",
    "MPFR", "Filesystem", "Libc", "Libc.Libdl", "BinaryPlatforms", "ScopedValues", "StackTraces", "Docs",
    "Sort", "TOML", "Sys", "GMP", "GMP.MPZ", "Unicode", "CoreLogging", "Threads", "Terminals", "Cartesian",
    # Core's (#3183): `using Core.IR` (Serialization), `using Core.Intrinsics: llvmcall` (Random).
    "Core.IR", "Core.Intrinsics",
]

# A path under Base, or under Core where it starts `Core.`.
function reach(path)
    ps = split(path, ".")
    ps[1] == "Core" ? foldl((m, p) -> getglobal(m, Symbol(p)), ps[2:end]; init = Core) :
        foldl((m, p) -> getglobal(m, Symbol(p)), ps; init = Base)
end
const MODS = [reach(p) for p in PATHS]
for (i, m) in enumerate(MODS)
    p = parentmodule(m)
    p === Base || p === Core || findfirst(x -> x === p, MODS) < i || error("$(PATHS[i])'s parent comes after it")
end
length(MODS) < 255 || error("255 is Core's tag")
# A module's tag: 0 for Base, 255 for Core, else its place in the table, from 1.
tag(m) = m === Base ? 0 : m === Core ? 255 : findfirst(x -> x === m, MODS)

bytes(s) = collect(codeunits(string(s)))

# The values of the submodules' names that the prelude binds in Base (`apart_names.jl`, which runs first).
const OWN = let text = read(joinpath(ROOT, crate_path("eval"), "src", "apart_names.rt"), String), types = type_modules()
    list(n) = [parse(Int, x) for x in split(match(Regex("pub const $n: [^=]*= \\[([^\\]]*)\\]"), text)[1], r"[,\s]+"; keepempty = false)]
    bs, at = UInt8.(list("HOME_BYTES")), 0
    own = Dict{String, Any}()
    for (k, m) in zip(list("HOME_LENS"), list("HOME_MODULES"))
        n = String(bs[at+1:at+k])
        at += k
        own[n] = getglobal(types[m+1], Symbol(n))
    end
    own
end
sorted(ns) = sort!([string(n) for n in ns]; by = codeunits)

# Each entry is a name's bytes after one or two leading tags, so that one table of names says whose it is.
modules = [vcat(UInt8(tag(parentmodule(m))), bytes(nameof(m))) for m in MODS]
exports = Vector{UInt8}[]
publics = Vector{UInt8}[]
shared = Vector{UInt8}[]
owned = Vector{UInt8}[]
aliases = Vector{UInt8}[]
held = Vector{UInt8}[]
for (i, m) in enumerate(MODS)
    for n in sorted(names(m))
        push!(Base.isexported(m, Symbol(n)) ? exports : publics, vcat(UInt8(i), bytes(n)))
    end
    for n in sorted(names(m; all = true, imported = true))
        s = Symbol(n)
        isdefined(m, s) || continue
        v = getglobal(m, s)
        # Its own name and its children are bound as they are made.
        (v === m || (v isa Module && v in MODS && parentmodule(v) === m)) && continue
        # Every other name it binds, its own or imported, that an import of it finds (#3152); a
        # compiler-made name (`#f#1`) is left out.
        startswith(n, "#") || push!(held, vcat(UInt8(i), bytes(n)))
        if isdefined(Base, s) && getglobal(Base, s) === v
            push!(shared, vcat(UInt8(i), bytes(n)))
        elseif haskey(OWN, string(n)) && OWN[string(n)] === v
            push!(owned, vcat(UInt8(i), bytes(n)))
        elseif v isa Module && v in MODS
            # Another of the table's modules, bound under a name of this one (`Base.BinaryPlatforms.Libdl`).
            push!(aliases, vcat(UInt8(i), UInt8(tag(v)), bytes(n)))
        end
    end
end

function flat(xs)
    lens = [length(x) for x in xs]
    all(<(256), lens) || error("an entry of 256 bytes or more")
    bs = reduce(vcat, xs; init = UInt8[])
    length(bs) <= 10000 || error("$(length(bs)) bytes: split the table, since `types` holds arrays of up to 10000")
    lens, bs
end

# The held names in parts of at most 10000 bytes each, in order; `modules::sys_holds` reads `HELD_PARTS` of them.
const HELD_PARTS = 3
function parts(xs, HELD_PARTS = HELD_PARTS)
    out = [Vector{UInt8}[]]
    size = 0
    for x in xs
        if size + length(x) > 10000
            push!(out, Vector{UInt8}[])
            size = 0
        end
        push!(out[end], x)
        size += length(x)
    end
    length(out) <= HELD_PARTS || error("$(length(out)) parts of held names: raise HELD_PARTS and read the new part in `modules::sys_holds`")
    while length(out) < HELD_PARTS
        push!(out, Vector{UInt8}[])
    end
    out
end

function numbers(io, xs)
    for (i, v) in enumerate(xs)
        print(io, i % 16 == 1 ? "\n    " : " ", Int(v), ",")
    end
    println(io)
end

code = IOBuffer()
println(code, """
//! Base's submodules that Verne makes (#2845), and Core's `IR` and `Intrinsics` (#3183), as Julia $(VERSION)'s sysimage has them: $(join(PATHS, ", ")).
//!
//! Generated by tools/julia/sys_names.jl from Julia's own modules: don't edit it by hand. Each table is a
//! list of entries, `*_LENS` each one's length and `*_BYTES` their bytes run together; an entry is one or
//! two tags, then a name. A tag is 0 for Base, 255 for Core (a parent only: `Core.IR`'s and `Core.Intrinsics`'), else a module's
//! place in `MODULES`, from 1.
//!
//! - `MODULES`: each module, its parent's tag and then its name, each after its parent.
//! - `EXPORTS`: what each exports, its tag and a name.
//! - `PUBLICS`: what each declares public and doesn't export (`Base.Iterators.map`), its tag and a name.
//! - `SHARED`: its names that are Base's own bindings (`Base.Iterators.zip === Base.zip`), its tag and a
//!   name; its own name and its children aren't listed.
//! - `OWNED1`, `OWNED2`: its own names that the prelude binds in Base, which Julia's Base lacks
//!   (`Base.Iterators.take`), its tag and a name, in parts.
//! - `ALIASES`: another module of the table bound under its name, its tag, that module's, and the name.
//! - `HELD1`, `HELD2`, `HELD3`: every other name each binds, its own or imported (`Base.Libc.Libdl.dlopen`,
//!   `Base.Filesystem.JL_O_CREAT`), its tag and a name, in parts. An import of one binds, and a read of
//!   it is refused where Verne holds no value (#3152).
""")
owned_parts = [(string("OWNED", k), xs, "own names") for (k, xs) in enumerate(parts(owned, 2))]
held_parts = [(string("HELD", k), xs, "held names") for (k, xs) in enumerate(parts(held))]
for (nm, xs, what) in vcat([("MODULES", modules, "modules"), ("EXPORTS", exports, "exports"), ("PUBLICS", publics, "public names"),
                            ("SHARED", shared, "names shared with Base"), ("ALIASES", aliases, "aliases")], owned_parts, held_parts)
    lens, bs = flat(xs)
    print(code, "/// The $what' lengths.\npub const $(nm)_LENS: [u8; $(length(lens))] = [")
    numbers(code, lens)
    println(code, "];\n")
    print(code, "/// The $what' bytes, run together.\npub const $(nm)_BYTES: [u8; $(length(bs))] = [")
    numbers(code, bs)
    println(code, "];\n")
end

write(joinpath(ROOT, crate_path("eval"), "src", "sys_names.rt"), rstrip(String(take!(code))) * "\n")
println("$(length(MODS)) modules, $(length(exports)) exports, $(length(publics)) public, $(length(shared)) shared, $(length(aliases)) aliases, $(length(held)) held")
