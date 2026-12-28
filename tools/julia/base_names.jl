# Writes crates/verne/eval/src/base_names.rt and crates/verne/eval/specs/BaseNames.antt: the names that Base and
# Core export, and those every module binds for itself (`eval` and `include`, #2563), which a program can
# read without defining them (#513). Verne refuses those it doesn't model ("not supported by verne yet")
# rather than call them undefined. Of them, the types: a method a program defines on one's name is the
# type's constructor, not a new function's (#2910).
#
#   tools/shell/julia_probe.sh tools/julia/base_names.jl
#
# Run it under the reference Julia (tools/reference_julia) only, and check the result in.

include(joinpath(@__DIR__, "gen_common.jl"))

# A new module's own bindings, but its name: `eval` and `include` (1.14 binds them in every module, `Main` too).
own = [n for n in names(Module(:M); all = true) if n !== :M]
# Only the exported names: `names(m)` also gives those `m` makes public without exporting them (`Base.tail`),
# which a module using `m` doesn't see (#3302).
exports(m) = [n for n in names(m) if Base.isexported(m, n)]
exported = sort!(unique!(String[string(n) for n in union(exports(Base), exports(Core), own)]); by = codeunits)
# Core's own exports: what a `baremodule` sees by its implicit `using Core` (#2353).
core = sort!(String[string(n) for n in exports(Core)]; by = codeunits)
# The names Base makes public without exporting them (#3302): Main doesn't see them, and rc2's `UndefVarError`
# for one adds "Hint: a global variable of this name also exists in Base.". Core makes none so.
public = sort!(String[string(n) for n in names(Base) if !Base.isexported(Base, n)]; by = codeunits)
isempty([n for n in names(Core) if !Base.isexported(Core, n)]) || error("Core makes a name public without exporting it")
# The names of types: what `jl_get_existing_strong_gf` (src/module.c) asks of an implicitly imported name. Only an
# exported name is one, where `names` also gives those that are public (`Base.Event`).
is_type(m, n) = Base.isexported(m, n) && isdefined(m, n) && getglobal(m, n) isa Type
types = sort!(unique!(String[string(n) for m in (Base, Core) for n in names(m) if is_type(m, n)]); by = codeunits)
# The names of Base's own generic functions that Base exports (#3247): a program may add a method to one Verne
# holds no value for, which makes Base's function. Not a builtin (`Core.Builtin`), not a type, not Core's.
function is_func(n)
    Base.isexported(Base, n) && isdefined(Base, n) || return false
    v = getglobal(Base, n)
    v isa Function && !(v isa Core.Builtin) && !(v isa Type) && parentmodule(v) === Base
end
funcs = sort!(String[string(n) for n in names(Base) if is_func(n)]; by = codeunits)

# The table as two arrays of integers, which specs can name (`types` holds arrays of up to 10000 known
# integers): each name's length, and the names' bytes run together.
const LENS = [ncodeunits(n) for n in exported]
const BYTES = reduce(vcat, [collect(codeunits(n)) for n in exported])
length(BYTES) <= 10000 || error("$(length(BYTES)) bytes: split BYTES, since `types` holds arrays of up to 10000")
const CORE_LENS = [ncodeunits(n) for n in core]
const CORE_BYTES = reduce(vcat, [collect(codeunits(n)) for n in core])
# The names every one of Base's submodules made by `module` binds to Base's own value (#3152): Base exports
# each, and each such submodule, which sees Base's exports through its implicit `using Base`, neither lacks
# it nor binds it to anything else (`Base.Sys.which` is Sys's own, so `which` isn't one). A name
# `names(Base)` gives only as public isn't one: no submodule sees it. A `baremodule` (`Base.BuildSettings`)
# uses Core alone, so it sees none of them.
subs = [getglobal(Base, n) for n in names(Base; all = true)
        if isdefined(Base, n) && getglobal(Base, n) isa Module && getglobal(Base, n) !== Base && parentmodule(getglobal(Base, n)) === Base
           && Base in ccall(:jl_module_usings, Any, (Any,), getglobal(Base, n))]
shared_in(n) = Base.isexported(Base, n) && isdefined(Base, n) && all(m -> isdefined(m, n) && getglobal(m, n) === getglobal(Base, n), subs)
shared = sort!(String[string(n) for n in names(Base) if shared_in(n)]; by = codeunits)
const PUBLIC_LENS = [ncodeunits(n) for n in public]
const PUBLIC_BYTES = reduce(vcat, [collect(codeunits(n)) for n in public])
const TYPE_LENS = [ncodeunits(n) for n in types]
const TYPE_BYTES = reduce(vcat, [collect(codeunits(n)) for n in types])
const SHARED_LENS = [ncodeunits(n) for n in shared]
const SHARED_BYTES = reduce(vcat, [collect(codeunits(n)) for n in shared])
length(SHARED_BYTES) <= 10000 || error("$(length(SHARED_BYTES)) bytes: split SHARED_BYTES")
const FUNC_LENS = [ncodeunits(n) for n in funcs]
const FUNC_BYTES = reduce(vcat, [collect(codeunits(n)) for n in funcs])
length(FUNC_BYTES) <= 10000 || error("$(length(FUNC_BYTES)) bytes: split FUNC_BYTES")

function numbers(io, xs)
    for (i, v) in enumerate(xs)
        print(io, i % 16 == 1 ? "\n    " : " ", v, ",")
    end
    println(io)
end

code = IOBuffer()
println(code, """
//! The names that Base and Core export in Julia $(VERSION) (#513), and those every module binds for
//! itself, `eval` and `include` (#2563): a program reads them without defining them, so a name Verne
//! doesn't model is refused, not undefined.
//!
//! Generated by tools/julia/base_names.jl from Julia's own `names(Base)`, `names(Core)` and a new
//! module's names, `Base.isexported` telling the exports from the names Base makes public only: don't edit it by hand. The names are in byte order: `LENS` has each one's length,
//! and `BYTES` their bytes run together.

ghost { use Rattle.eval.specs.BaseNames as spec };

use lexer::scan::same;

/// Whether `n` is one of the names whose lengths are `lens`, run together in `bytes` (`spec.in_flat`).
pub fn in_flat(n: &[u8], lens: &[u8], bytes: &[u8]) -> bool
    ensures { result ≡ spec.in_flat n.now lens.now bytes.now }
{
    let mut off: usize = 0;
    for &k in lens {
        if (k as usize) > bytes.len() - off {
            return false;
        }
        let end = off + (k as usize);
        if same(n, &bytes[off..end]) {
            return true;
        }
        off = end;
    }
    false
}

/// Whether Base or Core exports `n`, or every module binds it (`eval`, `include`).
pub fn is_base_export(n: &[u8]) -> bool
    ensures { result ≡ spec.is_base_export n.now }
{
    in_flat(n, &LENS, &BYTES)
}

/// Whether Core exports `n`: what a `baremodule` sees by its implicit `using Core` (#2353).
pub fn is_core_export(n: &[u8]) -> bool
    ensures { result ≡ spec.is_core_export n.now }
{
    in_flat(n, &CORE_LENS, &CORE_BYTES)
}

/// Whether Base makes `n` public without exporting it (#3302): `Base.tail`, which Main doesn't see.
pub fn is_base_public(n: &[u8]) -> bool
    ensures { result ≡ spec.is_base_public n.now }
{
    in_flat(n, &PUBLIC_LENS, &PUBLIC_BYTES)
}

/// Whether Base or Core exports `n` as a type's name (#2910).
pub fn is_type_export(n: &[u8]) -> bool
    ensures { result ≡ spec.is_type_export n.now }
{
    in_flat(n, &TYPE_LENS, &TYPE_BYTES)
}

/// Whether every one of Base's submodules made by `module` binds `n` to Base's own value (#3152): Base
/// exports it, and no such submodule lacks it or binds it to anything else.
pub fn is_sub_shared(n: &[u8]) -> bool
    ensures { result ≡ spec.is_sub_shared n.now }
{
    in_flat(n, &SHARED_LENS, &SHARED_BYTES)
}

/// Whether Base exports `n` as one of its own generic functions (#3247).
pub fn is_func_export(n: &[u8]) -> bool
    ensures { result ≡ spec.is_func_export n.now }
{
    in_flat(n, &FUNC_LENS, &FUNC_BYTES)
}
""")
print(code, "/// Each name's length.\npub const LENS: [u8; $(length(LENS))] = [")
numbers(code, LENS)
println(code, "];\n")
print(code, "/// The names' bytes, run together.\npub const BYTES: [u8; $(length(BYTES))] = [")
numbers(code, BYTES)
println(code, "];\n")
print(code, "/// Core's exports' lengths.\npub const CORE_LENS: [u8; $(length(CORE_LENS))] = [")
numbers(code, CORE_LENS)
println(code, "];\n")
print(code, "/// Core's exports' bytes, run together.\npub const CORE_BYTES: [u8; $(length(CORE_BYTES))] = [")
numbers(code, CORE_BYTES)
println(code, "];\n")
print(code, "/// The lengths of the names Base makes public only.\npub const PUBLIC_LENS: [u8; $(length(PUBLIC_LENS))] = [")
numbers(code, PUBLIC_LENS)
println(code, "];\n")
print(code, "/// The names Base makes public only, their bytes run together.\npub const PUBLIC_BYTES: [u8; $(length(PUBLIC_BYTES))] = [")
numbers(code, PUBLIC_BYTES)
println(code, "];\n")
print(code, "/// The exported types' names' lengths.\npub const TYPE_LENS: [u8; $(length(TYPE_LENS))] = [")
numbers(code, TYPE_LENS)
println(code, "];\n")
print(code, "/// The exported types' names' bytes, run together.\npub const TYPE_BYTES: [u8; $(length(TYPE_BYTES))] = [")
numbers(code, TYPE_BYTES)
println(code, "];\n")
print(code, "/// The names Base's submodules share with Base: their lengths.\npub const SHARED_LENS: [u8; $(length(SHARED_LENS))] = [")
numbers(code, SHARED_LENS)
println(code, "];\n")
print(code, "/// The names Base's submodules share with Base: their bytes, run together.\npub const SHARED_BYTES: [u8; $(length(SHARED_BYTES))] = [")
numbers(code, SHARED_BYTES)
println(code, "];\n")
print(code, "/// Base's exported generic functions' names' lengths.\npub const FUNC_LENS: [u8; $(length(FUNC_LENS))] = [")
numbers(code, FUNC_LENS)
println(code, "];\n")
print(code, "/// Base's exported generic functions' names' bytes, run together.\npub const FUNC_BYTES: [u8; $(length(FUNC_BYTES))] = [")
numbers(code, FUNC_BYTES)
println(code, "];")

spec = """
-- The names that Base and Core export in Julia $(VERSION) (#513), and `eval` and `include`, which every
-- module binds for itself (#2563), Core's own exports, the names Base makes public without exporting them
-- (#3302), those that name a type, and those every one of Base's submodules made by `module` binds to Base's
-- own value. The tables are `LENS` and `BYTES`, `CORE_LENS` and `CORE_BYTES`, `PUBLIC_LENS` and `PUBLIC_BYTES`,
-- `TYPE_LENS` and `TYPE_BYTES`, and `SHARED_LENS` and `SHARED_BYTES`, in
-- src/base_names.rt, generated by tools/julia/base_names.jl: each name's length, and the names' bytes run
-- together.
from std.Bool use Bool, false, cond, ◌||◌
from std.List use List, [], ◌∷◌
from RattleGenerated.Prelude use take, drop, length, leb
from Prim.Native.Nat use ℕ
from Rattle.lexer.specs.Lex use same
from Rattle.eval.types use base_names-LENS, base_names-BYTES, base_names-CORE_LENS, base_names-CORE_BYTES,
    base_names-PUBLIC_LENS, base_names-PUBLIC_BYTES, base_names-TYPE_LENS, base_names-TYPE_BYTES, base_names-FUNC_LENS, base_names-FUNC_BYTES, base_names-SHARED_LENS, base_names-SHARED_BYTES

-- Whether a name is one of those whose lengths are `ks`, run together in `bs`; a length past the bytes
-- ends the search.
abbrev pub in_flat : List ℕ → List ℕ → List ℕ → Bool
in_flat n [] bs = false
in_flat n (k ∷ ks) bs = cond (leb k (length bs)) (same n (take k bs) || in_flat n ks (drop k bs)) false

-- Whether Base or Core exports a name, or every module binds it (`eval`, `include`).
unfoldable pub is_base_export : List ℕ → Bool
is_base_export n = in_flat n base_names-LENS base_names-BYTES

-- Whether Core exports a name: what a `baremodule` sees by its implicit `using Core` (#2353).
unfoldable pub is_core_export : List ℕ → Bool
is_core_export n = in_flat n base_names-CORE_LENS base_names-CORE_BYTES

-- Whether Base makes a name public without exporting it (#3302): `Base.tail`, which Main doesn't see.
unfoldable pub is_base_public : List ℕ → Bool
is_base_public n = in_flat n base_names-PUBLIC_LENS base_names-PUBLIC_BYTES

-- Whether Base or Core exports a name as a type's (#2910).
unfoldable pub is_type_export : List ℕ → Bool
is_type_export n = in_flat n base_names-TYPE_LENS base_names-TYPE_BYTES

-- Whether every one of Base's submodules made by `module` binds a name to Base's own value (#3152): Base
-- exports it, and no such submodule lacks it or binds it to anything else.
unfoldable pub is_sub_shared : List ℕ → Bool
is_sub_shared n = in_flat n base_names-SHARED_LENS base_names-SHARED_BYTES

-- Whether Base exports a name as one of its own generic functions (#3247).
unfoldable pub is_func_export : List ℕ → Bool
is_func_export n = in_flat n base_names-FUNC_LENS base_names-FUNC_BYTES
"""

write(joinpath(ROOT, crate_path("eval"), "src", "base_names.rt"), take!(code))
write(joinpath(ROOT, crate_path("eval"), "specs", "BaseNames.antt"), spec)
println("$(length(exported)) names, $(length(BYTES)) bytes; $(length(funcs)) functions, $(length(FUNC_BYTES)) bytes; $(length(shared)) shared by $(length(subs)) submodules")
