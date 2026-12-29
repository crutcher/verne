# Writes crates/verne/eval/src/base_methods.rt and crates/verne/eval/specs/BaseMethods.antt: Base's methods of
# Verne's builtin operators and constructors, as tables from which `eval`'s `Candidates` computes the closest
# candidates Julia lists for a builtin's `MethodError` (#1682, #1675, #1457), as Julia's own
# `show_method_candidates` (base/errorshow.jl) ranks and prints them.
#
#   tools/shell/julia_probe.sh tools/julia/base_methods.jl [--print]
#
# Run it under the reference Julia (tools/reference_julia) only, and check the result in.
#
# `show_method_candidates` writes one line for each of `f`'s methods. It walks the method's parameters with
# the argument types, and a parameter is matched when the signature's prefix so far meets the arguments'
# (`typeintersect`); after a parameter that isn't, the parameter's own type stands in for the argument's.
# A method's score is the number of matched parameters (and of arguments past a vararg that are under its
# type), and the list is the lines sorted by score, best first, stably, the first three, then `...`.
#
# Verne's values come in kinds (`KINDS`), each one Julia type or a few. This script models each method's
# line, for one or two arguments, by its slots: each slot's text when matched and when not, which kinds
# match it, whether it matches only the kind the first argument had (a `where T` shared by both), and its
# weight and bonus in the score. It then checks, for every operator, every count of arguments and every
# tuple of kinds, that the model's list is what Julia prints for every sample of those kinds, and lists
# the tuple (`ROWS`' masks) only then: when every sample throws that very `MethodError`, every sample's list
# is the same, and every candidate is Base's or Core's (a standard library's place names the reference
# build's install path). It stops on any list the model gets wrong.

include(joinpath(@__DIR__, "gen_common.jl"))


using Base: unwrap_unionall, rewrap_unionall, isvarargtype, unwrapva

# The functions, by Verne's codes (eval's `Builtins.op_of`) and the names Julia reports. `<` and `<=` report
# `isless`; `÷` is `div` and `%` is `rem`. A code is read by its key from eval's generated `ops.rt`
# (`OP_<KEY>`), so a row added to or retired from builtins.tsv (#2748) renumbers nothing here.
const OPS_RT = read(joinpath(ROOT, crate_path("eval"), "src", "ops.rt"), String)
function op_code(key)
    m = match(Regex("pub const OP_$(uppercase(key)): u64 = ([0-9]+);"), OPS_RT)
    m === nothing && error("ops.rt has no OP_$(uppercase(key)): rerun tools/typescript/src/builtins_table.ts")
    parse(Int, m.captures[1])
end
const OPS = [(op_code(k), name, f) for (k, name, f) in [("plus", "+", +), ("minus", "-", -), ("times", "*", *),
    ("div", "div", div), ("rem", "rem", rem), ("mod", "mod", mod), ("fld", "fld", fld), ("cld", "cld", cld),
    ("and", "&", &), ("or", "|", |), ("xor", "xor", xor), ("shl", "<<", <<), ("shr", ">>", >>),
    ("ushr", ">>>", >>>), ("not", "!", !), ("bnot", "~", ~), ("divide", "/", /), ("float64", "Float64", Float64),
    ("int64", "Int64", Int64), ("bool", "Bool", Bool), ("pow", "^", ^), ("isless", "isless", isless),
    ("char", "Char", Char)]]

vfun(x) = x
struct VStruct end

# Verne's kinds of value, by their codes (`Candidates.kind`): the spec's pattern, the Rattle variant's, and
# samples. The first sample's type stands for the kind in the model; the others check that it may.
const KINDS = [
    ("(int w)", "Value::Int(_)", Any[1, -2]),
    ("(float x)", "Value::Float(_)", Any[1.5]),
    ("(bool b)", "Value::Bool(_)", Any[true, false]),
    ("nothing", "Value::Nothing", Any[nothing]),
    ("(str b)", "Value::Str(_)", Any["a", ""]),
    ("(chr c)", "Value::Char(_)", Any['b']),
    ("(symbol s)", "Value::Symbol(_)", Any[:s]),
    ("(tuple t)", "Value::Tuple(_)", Any[(1, 2), (), (1, "a"), (1.5,)]),
    ("(range a z)", "Value::Range(_, _)", Any[1:3, 2:1]),
    ("(function d n)", "Value::Function(_, _)", Any[+, sin, vfun]),
    ("(typ h n)", "Value::Type(_, _)", Any[Int64, String, Nothing, VStruct])]
const NK = length(KINDS)
kt(k) = typeof(KINDS[k+1][3][1])
ktuples(n) = n == 0 ? [Int[]] : n == 1 ? [[a] for a in 0:NK-1] : [[a, b] for a in 0:NK-1 for b in 0:NK-1]

# ---- Julia's own line, in parts (`show_method_candidates`'s loop, base/errorshow.jl:739)

# A method's line for argument types `ts`, in parts: the text before the first slot, each slot's text and
# whether it matched, each argument's bonus past a vararg, the text after the last slot, and where the
# method is. Nothing if the method isn't one of `f`'s own.
function parts(f, method, ts)
    buf = IOBuffer(); iob0 = iob = IOContext(buf, :color => false)
    tv = Any[]; sig0 = method.sig
    while isa(sig0, UnionAll)
        push!(tv, sig0.var); iob = IOContext(iob, :unionall_env => sig0.var); sig0 = sig0.body
    end
    s1 = sig0.parameters[1]
    isa(f, rewrap_unionall(s1, method.sig)) || return nothing
    cut() = String(take!(buf))
    print(iob, "  "); Base.show_signature_function(iob, s1); print(iob, "(")
    head = cut()
    t_i = Any[ts...]; slots = Tuple{String,Bool,Bool}[]
    sig = sig0.parameters[2:end]
    for i = 1:min(length(t_i), length(sig))
        i > 1 && print(iob, ", ")
        if isvarargtype(sig[i])
            sigstr = Core.svec(unwrapva(unwrap_unionall(sig[i])), "..."); j = length(t_i)
        else
            sigstr = Core.svec(sig[i],); j = i
        end
        t_in = typeintersect(rewrap_unionall(Tuple{sig[1:i]...}, method.sig), rewrap_unionall(Tuple{t_i[1:j]...}, method.sig))
        if t_in === Union{}
            if isvarargtype(sig[i])
                print(iob, "!Matched::", sigstr...)
            else
                Base.show_type_diff(iob, sig[i], t_i[i], false)
            end
            t_i[i] = sig[i]
            push!(slots, (cut(), false, j == i))
        else
            print(iob, "::", sigstr...)
            push!(slots, (cut(), true, j == i))
        end
    end
    bonus = falses(length(ts))
    if length(t_i) > length(sig) && !isempty(sig) && isvarargtype(sig[end])
        for (q, t) in enumerate(ts[length(sig):end])
            if t <: rewrap_unionall(unwrapva(unwrap_unionall(sig[end])), method.sig)
                bonus[length(sig)+q-1] = true
            end
        end
    end
    if length(t_i) < length(sig)
        for (k, sigtype) in enumerate(sig[length(t_i)+1:end])
            sigtype = isvarargtype(sigtype) ? unwrap_unionall(sigtype) : sigtype
            sigstr = isvarargtype(sigtype) ? Core.svec(unwrapva(sigtype), "...") : Core.svec(sigtype,)
            if !((min(length(t_i), length(sig)) == 0) && k == 1)
                print(iob, ", ")
            end
            if k == 1 && isvarargtype(sigtype)
                print(iob, sigstr...)
            else
                print(iob, "!Matched::", sigstr...)
            end
        end
    end
    print(iob, ")")
    isempty(Base.kwarg_decl(method)) || error("a method with keywords: $method")
    Base.show_method_params(iob0, tv)
    tail = cut()
    file, line = Base.updated_methodloc(method)
    file === nothing && (file = string(method.file))
    Base.stacktrace_contract_userdir() && (file = Base.contractuser(file))
    io = IOBuffer()
    Base.print_module_path_file(IOContext(io, :color => false), Base.parentmodule_before_main(method), string(file), line;
        modulecolor = :normal, digit_align_width = 3)
    at = String(take!(io))
    startswith(at, "   @ ") || error("unexpected place: $at")
    (head = head, slots = slots, bonus = bonus, tail = tail, at = at[6:end])
end

# What `showerror` writes for `f(args...)`'s `MethodError` from "Closest candidates are:" on, each line; nothing
# if the call doesn't throw that very `MethodError` (`fld(x, y)` throws `div(x, y, RoundDown)`'s), or its
# report isn't the plain one.
function julia_list(f, args)
    e = try
        f(args...)
        return nothing
    catch e
        e
    end
    (e isa MethodError && e.f === f && e.args === args) || return nothing
    s = sprint(showerror, e)
    startswith(s, "MethodError: no method matching ") || return nothing
    occursin("exists, but no method is defined for this combination of argument types", s) || return nothing
    i = findfirst("\n\nClosest candidates are:\n", s)
    i === nothing && return nothing
    lines = split(chomp(s[last(i)+1:end]), '\n')
    lines[end] == "  ..." || return nothing
    String.(lines)
end

# ---- The model: each method's slots

# A slot's test: the kinds that match it (a mask), and whether it matches only the first argument's kind
# when the first slot matched (`same`).
function fit(f, m, n, i, rows)
    T = Dict(ks => rows[ks].slots[i][2] for ks in ktuples(n))
    meets = 0
    for ks in ktuples(n)
        T[ks] && (meets |= 1 << ks[i])
    end
    inm(k) = (meets >> k) & 1 == 1
    for same in (false, true)
        same && i == 1 && continue
        if all(ks -> (same && rows[ks].slots[1][2] ? ks[i] == ks[1] && inm(ks[i]) : inm(ks[i])) == T[ks], ktuples(n))
            return (meets, same)
        end
    end
    error("$(m.sig), slot $i of $n: a match the model doesn't have")
end

# One candidate's model: head, tail, place, and two slots (on, off, meets, same, weight, bonus); a slot
# past the arguments, or past the parameters, is empty.
function model(f, m, n)
    rows = Dict(ks => parts(f, m, Any[kt(k) for k in ks]) for ks in ktuples(n))
    r1 = first(values(rows))
    for r in values(rows)
        (r.head, r.tail, r.at) == (r1.head, r1.tail, r1.at) || error("$(m.sig): its text outside the slots varies")
    end
    slots = []
    for i in 1:2
        if i > n
            push!(slots, ("", "", 0, false, 0, 0))
            continue
        end
        bonus = 0
        for ks in ktuples(n)
            rows[ks].bonus[i] && (bonus |= 1 << ks[i])
        end
        for ks in ktuples(n)
            rows[ks].bonus[i] == ((bonus >> ks[i]) & 1 == 1) || error("$(m.sig): a bonus the model doesn't have")
        end
        if i > length(r1.slots)
            push!(slots, ("", "", 0, false, 0, bonus))
            continue
        end
        on = Set(r.slots[i][1] for r in values(rows) if r.slots[i][2])
        off = Set(r.slots[i][1] for r in values(rows) if !r.slots[i][2])
        (length(on) ≤ 1 && length(off) ≤ 1) || error("$(m.sig), slot $i: its text varies with the kind")
        weights = Set(r.slots[i][3] for r in values(rows))
        length(weights) == 1 || error("$(m.sig), slot $i: its weight varies")
        meets, same = fit(f, m, n, i, rows)
        push!(slots, (isempty(on) ? "" : only(on), isempty(off) ? "" : only(off), meets, same, only(weights) ? 1 : 0, bonus))
    end
    (head = r1.head, tail = r1.tail, at = r1.at, slots = slots)
end

inmask(m, k) = (m >> k) & 1 == 1

# A candidate's score and line for kinds `ks`, as `Candidates` computes them.
function score_line(c, ks)
    k0 = length(ks) ≥ 1 ? ks[1] : 0
    k1 = length(ks) ≥ 2 ? ks[2] : 0
    s0, s1 = c.slots
    m0 = inmask(s0[3], k0)
    m1 = s1[4] && m0 ? k1 == k0 && inmask(s1[3], k1) : inmask(s1[3], k1)
    score = (m0 ? s0[5] : 0) + (inmask(s0[6], k0) ? 1 : 0) + (m1 ? s1[5] : 0) + (inmask(s1[6], k1) ? 1 : 0)
    (score, "  " * c.head[3:end] * (m0 ? s0[1] : s0[2]) * (m1 ? s1[1] : s1[2]) * c.tail, "   @ " * c.at)
end

# The first three lines of the model's list for kinds `ks`: by score, best first, stably.
function model_list(cands, ks)
    sl = [score_line(c, ks) for c in cands]
    order = sortperm([-s for (s, _, _) in sl])   # sortperm is stable
    lines = String[]
    for i in order[1:min(3, end)]
        push!(lines, sl[i][2], sl[i][3])
    end
    (order[1:min(3, end)], lines)
end

portable(at) = startswith(at, "Base ") || startswith(at, "Core ")

struct Row
    op::Int
    n::Int
    cands::Vector{Any}   # the kept candidates' models, in method table order
    masks::Vector{Int}   # which tuples of kinds are listed: for two arguments, the second's kinds by the first's
end

rows = Row[]
report = String[]
for (o, name, f) in OPS
    ms = [m for m in methods(f) if parts(f, m, Any[]) !== nothing]
    for n in 0:2
        cands = [model(f, m, n) for m in ms]
        keep = Set{Int}()
        listed = Vector{Int}[]
        for ks in ktuples(n)
            samples = n == 0 ? [()] : n == 1 ? [(a,) for a in KINDS[ks[1]+1][3]] :
                [(a, b) for a in KINDS[ks[1]+1][3] for b in KINDS[ks[2]+1][3]]
            lists = [julia_list(f, s) for s in samples]
            all(l -> l !== nothing && l == lists[1], lists) || continue
            jl = lists[1]
            all(portable(jl[i][6:end]) for i in 2:2:length(jl)-1) || continue
            length(ms) > 3 || error("$name: $(length(ms)) methods, and the model writes `...` after three")
            top, ml = model_list(cands, ks)
            ml == jl[1:end-1] || error("$name$(Tuple(kt(k) for k in ks)): the model's list\n  $(join(ml, "\n  "))\nisn't Julia's\n  $(join(jl, "\n  "))")
            union!(keep, top)
            push!(listed, ks)
        end
        isempty(listed) && continue
        kept = [cands[i] for i in sort(collect(keep))]
        # Without the methods left out, the first three are the same: every method in some first three is kept.
        for ks in listed
            _, a = model_list(cands, ks); _, b = model_list(kept, ks)
            a == b || error("pruning changed $name$(ks)")
        end
        masks = zeros(Int, NK)
        for ks in listed
            n == 2 ? (masks[ks[1]+1] |= 1 << ks[2]) : (masks[1] |= 1 << (n == 1 ? ks[1] : 0))
        end
        push!(rows, Row(o, n, kept, masks))
        push!(report, "$name/$n: $(length(listed)) of $(length(ktuples(n))) tuples of kinds listed, $(length(kept)) of $(length(ms)) methods kept")
    end
end

# A call with more than two arguments has the list of its first two's row when every method of the function
# takes at most two parameters, none a vararg (`many`): no method then accepts it, so Julia throws that very
# `MethodError`; and `show_method_candidates` matches and prints only the parameters a method has, so the
# arguments past two neither print nor score. The rows of two checked the first two's kinds; a call of three
# and of four, each kind past the first two, checks that the reasoning holds for one listed pair.
nparams(m) = length(unwrap_unionall(m.sig).parameters) - 1
hasva(m) = any(isvarargtype, unwrap_unionall(m.sig).parameters)
many = Int[]
for (o, name, f) in OPS
    i = findfirst(r -> r.op == o && r.n == 2, rows)
    i === nothing && continue
    ms = [m for m in methods(f) if parts(f, m, Any[]) !== nothing]
    if !all(m -> nparams(m) ≤ 2 && !hasva(m), ms)
        push!(report, "$name: a method takes more than two or a vararg, so no list for more arguments")
        continue
    end
    r = rows[i]
    ks = first(k for k in ktuples(2) if inmask(r.masks[k[1]+1], k[2]))
    _, want = model_list(r.cands, ks)
    a = KINDS[ks[1]+1][3][1]; b = KINDS[ks[2]+1][3][1]
    for k in 0:NK-1, c in KINDS[k+1][3], args in ((a, b, c), (a, b, c, c))
        jl = julia_list(f, args)
        (jl !== nothing && jl[1:end-1] == want) || error("$name$(args): not its first two's list")
    end
    push!(many, o)
    push!(report, "$name: the first two's list for more arguments")
end

# ---- The tables

# Every text in a pool of bytes, each a start and a length: the longest first, and one found in the pool
# already, as a part of a longer, not added again. (Rattle's `types` holds a table of up to 10000.)
texts = Set{String}()
for r in rows, c in r.cands
    push!(texts, c.head[3:end], c.tail, c.at)
    for s in c.slots
        push!(texts, s[1], s[2])
    end
end
pool = UInt8[]
for s in sort(collect(texts); by = s -> (-ncodeunits(s), s))
    isempty(s) || findfirst(codeunits(s), pool) !== nothing || append!(pool, codeunits(s))
end
length(pool) ≤ 10000 || error("the texts take $(length(pool)) bytes, and a table holds 10000")
function text!(s)
    isempty(s) && return (0, 0)
    (first(findfirst(codeunits(s), pool)) - 1, ncodeunits(s))
end

const CAND_WIDTH = 22
const ROW_WIDTH = 4 + NK
cand_words = Int[]
row_words = Int[]
for r in rows
    first = length(cand_words) ÷ CAND_WIDTH
    for c in r.cands
        for s in (c.head[3:end], c.tail, c.at)
            append!(cand_words, text!(s))
        end
        for s in c.slots
            append!(cand_words, text!(s[1])); append!(cand_words, text!(s[2]))
            append!(cand_words, [s[3], s[4] ? 1 : 0, s[5], s[6]])
        end
    end
    append!(row_words, [r.op, r.n, first, length(r.cands)]); append!(row_words, r.masks)
end

(length(cand_words) ≤ 10000 && length(row_words) ≤ 10000) || error("more candidates or rows than a table holds")

words(xs) = join(string.(xs), ", ")

code = IOBuffer()
println(code, """
//! Base's methods of Verne's builtin operators and constructors in Julia $(VERSION), as the tables from which
//! `candidates` computes the closest candidates Julia lists for a builtin's `MethodError` (#1682).
//!
//! Generated by tools/julia/base_methods.jl from Julia's own methods and `showerror`: don't edit it by hand.
//!
//! A row is a function (by `Builtins.op_of`'s code) called with 0, 1 or 2 arguments: `ROWS[$(ROW_WIDTH) r ..]` is
//! the code, the count, the row's first candidate, how many candidates it has, then $(NK) masks of the tuples
//! of kinds of value (`candidates::kind`) whose call has the row's list: for two arguments, the mask at the
//! first's kind has a bit for each kind of the second; else the first mask has one for each kind of the
//! one argument, or bit 0 for none. A candidate is one of the function's methods, those that may be in a
//! list's first three, in the method table's order: `CANDS[$(CAND_WIDTH) c ..]` is its text before the slots,
//! its text after them and where it is (after `@ `), each a start in `TEXT` and a length, then two slots
//! of 8: the slot's text when matched, its text when not, the mask of kinds that match it, 1 when a second
//! slot matches only the first argument's kind once the first slot matched, its weight and the mask of
//! kinds that add 1 to the score. Its score is its slots' weights where matched and their bonuses.

ghost { use Rattle.eval.specs.BaseMethods as spec };

/// The texts' bytes.
pub const TEXT: [u8; $(length(pool))] = [$(words(pool))];

/// The candidates, $(CAND_WIDTH) words each.
pub const CANDS: [u32; $(length(cand_words))] = [$(words(cand_words))];

/// The rows, $(ROW_WIDTH) words each.
pub const ROWS: [u32; $(length(row_words))] = [$(words(row_words))];

/// The row of function `o` called with `n` arguments, plus 1; 0 if there is none (`spec.row`).
pub fn row(o: u64, n: u64) -> u64
    ensures { result ≡ spec.row o n }
    ensures few { result ≤ $(length(rows)) }
{""")
for (i, r) in enumerate(rows)
    println(code, i == 1 ? "    if " : "    } else if ", "(o == $(r.op)) & (n == $(r.n)) {\n        $i")
end
println(code, "    } else {\n        0\n    }\n}")
tabled = sum(UInt64(1) << o for o in sort(unique(r.op for r in rows)))
all(r -> r.op < 64, rows) || error("an operation's code past 63 can't be a bit of `tabled_mask`")
println(code, """
/// Whether a call of function `o` with more than two arguments has its first two's list (`spec.many`).
pub fn many(o: u64) -> bool
    ensures { result ≡ spec.many o }
{
    $(isempty(many) ? "false" : join(["(o == $o)" for o in many], " | "))
}""")

spec = IOBuffer()
println(spec, """
-- Base's methods of Verne's builtin operators and constructors in Julia $(VERSION) (src/base_methods.rt's
-- tables, from which `Candidates` computes Julia's closest candidates, #1682): which function and count of
-- arguments has a row. Generated by tools/julia/base_methods.jl: don't edit it by hand.
from Prim.Native.Nat use ℕ
from native.Bool use eqb
from std.Bool use Bool, cond, false, ◌&&◌, ◌||◌

-- The row of function `o` called with `n` arguments, plus 1; 0 if there is none.
-- julia>=$(VERSION.major).$(VERSION.minor): Base's methods, their source lines and the method table's order, which every
-- version moves (docs/julia-versions.md); regenerated at each bump.
abbrev pub row : ℕ → ℕ → ℕ""")
print(spec, "row o n =")
for (i, r) in enumerate(rows)
    print(spec, "\n  cond (eqb o $(r.op) && eqb n $(r.n)) $i (")
end
println(spec, "0", ")"^length(rows))
println(spec, """
-- The functions with a row, a bit each, which `Builtins.call_mask` is checked against.
abbrev pub tabled_mask : ℕ
tabled_mask = $(Int(tabled))""")
println(spec, """
-- Whether a call of function `o` with more than two arguments has its first two's list.
abbrev pub many : ℕ → Bool
many o = $(isempty(many) ? "false" : join(["eqb o $o" for o in many], " || "))""")

if "--print" in ARGS
    print(String(take!(code)))
    print(String(take!(spec)))
else
    write(joinpath(ROOT, crate_path("eval"), "src", "base_methods.rt"), take!(code))
    write(joinpath(ROOT, crate_path("eval"), "specs", "BaseMethods.antt"), take!(spec))
end
foreach(l -> println(stderr, l), report)
for (o, name, f) in OPS
    any(r -> r.op == o, rows) || println(stderr, "$name: no row (every list names a place outside Base and Core, or none is listed)")
end
println(stderr, "text $(length(pool)) bytes, $(length(cand_words) ÷ CAND_WIDTH) candidates, $(length(rows)) rows")
