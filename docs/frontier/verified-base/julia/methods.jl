# The reference Julia's side of the join (join.ts): for each call of calls.tsv, the method that rc1 picks, that
# method's own text, and the texts of the methods below it, down to what Verne has: a row of `builtins.tsv` or
# a method that the prelude already holds.
#
#   julia methods.jl CALLS BUILTINS PINS > OUT
#
# PINS lists the prelude's blocks, `base/tuple.jl:163-172` a line. Lines out, tab-separated, texts escaped:
#
#   method  KEY  CALL  DEPTH  FILE:START-END  MODULE  KIND  SIG  TEXT
#   name    KEY  CALL  DEPTH  FILE:START-END  MODULE  KIND  NAME TEXT     a constant or a type that a text names
#
# CALL is `trial` or `edge`. DEPTH 0 is the method of the call itself. KIND is `plain`, or `eval` for a definition that a loop with
# `@eval` makes, whose text is then the statement in the loop, as it is. The methods below come from inference
# without optimisation (`code_typed(f, types; optimize = false)`): each call's method for its inferred types,
# all of them (three at most) where the types leave a choice. So the list is a good guess and no proof: a run
# decides.

const SHARE = normpath(joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia"))
const rows = Set{String}()
for l in eachline(ARGS[2])
    f = split(l, '\t')
    length(f) > 1 && f[1] != "key" && push!(rows, String(f[2]))
end
const pins = [(m = match(r"^(.*):(\d+)-(\d+)$", l); (m[1], parse(Int, m[2]), parse(Int, m[3]))) for l in eachline(ARGS[3])]

function place(m::Method)
    file, line = functionloc(m)
    f = normpath(string(file))
    (startswith(f, SHARE) ? relpath(f, SHARE) : f), Int(line), f
end

pinned(rel, line) = any(p -> p[1] == rel && p[2] <= line <= p[3], pins)

# The statement of a file that holds a line: from that line (a docstring above it left out) to its end.
function text_at(file, line)
    src = read(file, String)
    starts = [1; [i + 1 for i in findall(==(UInt8('\n')), codeunits(src))]]
    pos = starts[line]
    first_line = src[pos:prevind(src, line < length(starts) ? starts[line+1] : ncodeunits(src) + 1)]
    ex, next = try
        Meta.parse(src, pos; raise = false)
    catch
        nothing, pos
    end
    stop = max(pos, prevind(src, next))
    text = rstrip(src[pos:stop])
    e = count(==('\n'), text)
    String(text), line + e, occursin(r"^\s", first_line)
end

isdollar(t) = occursin(r"\$", split(t, '\n')[1])

function callees(f, tt)
    out = Method[]
    names = Any[]
    ci = try
        r = Base.code_typed(f, tt; optimize = false)
        isempty(r) ? nothing : first(r)[1]
    catch
        nothing
    end
    ci === nothing && return out
    slot(x) = ci.slottypes === nothing ? Any : ci.slottypes[x.id]
    function ty(x)
        x isa Core.SSAValue && return ci.ssavaluetypes[x.id]
        x isa Core.SlotNumber && return slot(x)
        x isa Core.Argument && return ci.slottypes[x.n]
        x isa GlobalRef && return isdefined(x.mod, x.name) ? Core.Const(getglobal(x.mod, x.name)) : Any
        x isa QuoteNode && return Core.Const(x.value)
        x isa Expr && x.head === :static_parameter && return Any
        x isa Expr && return Any
        Core.Const(x)
    end
    wide(t) = Core.Compiler.widenconst(t)
    sig1(t) = t isa Core.Const ? Core.Typeof(t.val) : wide(t)
    function add(ft, ats)
        ft isa Core.Const || return
        g = ft.val
        (g isa Core.Builtin || g isa Core.IntrinsicFunction) && return
        t = Tuple{Core.Typeof(g), ats...}
        ms = try
            Base._methods_by_ftype(t, 4, Base.get_world_counter())
        catch
            nothing
        end
        (ms === nothing || length(ms) > 3) && return
        for m in ms
            push!(out, m.method)
            push!(names, (g, m.spec_types))
        end
    end
    for ex in ci.code
        while ex isa Expr && ex.head in (:(=), :return) && !isempty(ex.args)
            ex = ex.args[end]
        end
        ex isa Core.ReturnNode && continue
        ex isa Expr && ex.head === :call || continue
        ft = ty(ex.args[1])
        ats = Any[sig1(ty(a)) for a in ex.args[2:end]]
        if ft isa Core.Const && ft.val === Core._apply_iterate
            g = ty(ex.args[3])
            flat = Any[]
            ok = true
            for t in ats[3:end]
                if t isa DataType && t <: Tuple && !Base.isvatuple(t)
                    append!(flat, t.parameters)
                else
                    ok = false
                end
            end
            ok && add(g, flat)
        else
            add(ft, ats)
        end
    end
    collect(zip(out, names))
end

shown(g) = g isa Function ? string(nameof(g)) : g isa Type ? string(Base.typename(Base.unwrap_unionall(g)).name) : ""

esc(s) = replace(escape_string(s), '\t' => "\\t")

# The constants and types that a method's text names, which no method list has: found by their text in Base's
# files, first the method's own. A name whose text isn't found is left to the run.
const FILES = [joinpath(d, f) for (d, _, fs) in walkdir(joinpath(SHARE, "base")) for f in fs if endswith(f, ".jl")]
const SRC = Dict(f => readlines(f) for f in FILES)
symbols(x::Symbol, out) = push!(out, x)
symbols(x::Expr, out) = foreach(a -> symbols(a, out), x.args)
symbols(x, out) = nothing

function defined_at(name, file)
    q = replace(string(name), r"([^\w])" => s"\\\1")
    r = Regex("^(const $q\\s*=|(mutable |abstract |primitive )?(struct|type) $q\\b)")
    for f in [file; FILES], (i, l) in enumerate(get(SRC, f, String[]))
        occursin(r, l) && return f, i
    end
    nothing
end

function constants(key, call, depth, text, mod, file, seen)
    out = Set{Symbol}()
    symbols(Meta.parse(text; raise = false), out)
    for s in sort!(collect(out))
        s in seen && continue
        isdefined(mod, s) || continue
        v = getglobal(mod, s)
        (v isa Function || v isa Module) && continue
        push!(seen, s)
        at = defined_at(s, file)
        at === nothing && (println(join(("name", key, call, depth, s, mod, "none", "", ""), '\t')); continue)
        t, stop, _ = text_at(at[1], at[2])
        constants(key, call, depth + 1, t, mod, at[1], seen)
        println(join(("name", key, call, depth, string(relpath(at[1], SHARE), ":", at[2], "-", stop), mod, "const", s, esc(t)), '\t'))
    end
end

function emit(key, call, depth, m, seen)
    rel, line, file = place(m)
    isfile(file) || (println(join(("method", key, call, depth, "$rel:$line-$line", m.module, "none", esc(string(m.sig)), ""), '\t')); return)
    text, stop, inner = text_at(file, line)
    kind = isdollar(text) || occursin("@eval", split(text, '\n')[1]) ? "eval" : inner ? "inner" : "plain"
    constants(key, call, depth, text, m.module, file, seen)
    println(join(("method", key, call, depth, "$rel:$line-$stop", m.module, kind, esc(string(m.sig)), esc(text)), '\t'))
end

function walk(key, call, target, f, tt, depth, seen)
    depth > 8 && return
    for (m, (g, st)) in callees(f, tt)
        m in seen && continue
        n = shown(g)
        g === target || !(n in rows) || continue
        rel, line, _ = place(m)
        pinned(rel, line) && continue
        push!(seen, m)
        ats = Tuple{Base.unwrap_unionall(st).parameters[2:end]...}
        walk(key, call, target, g, ats, depth + 1, seen)
        emit(key, call, depth + 1, m, seen)
    end
end

for l in eachline(ARGS[1])
    f = split(l, '\t')
    f[1] == "key" && continue
    m = Module(:Main)
    Core.eval(m, :(using Base))
    isempty(f[3]) || Core.eval(m, Meta.parseall(String(f[3])))
    for (call, src) in (("trial", f[4]), ("edge", f[5]))
        ex = Meta.parse(String(src))
        ex.head === :call || error(f[1])
        fun = Core.eval(m, ex.args[1])
        ats = Any[Core.Typeof(Core.eval(m, a)) for a in ex.args[2:end]]
        mm = Base._which(Tuple{Core.Typeof(fun), ats...}; raise = false)
        if mm === nothing
            println(join(("method", f[1], call, 0, "-", "-", fun isa Core.Builtin ? "builtin" : "none", "", ""), '\t'))
            continue
        end
        seen = Set{Any}([mm.method])
        walk(f[1], call, fun, fun, Tuple{ats...}, 0, seen)
        emit(f[1], call, 0, mm.method, seen)
    end
end

# Constants that hold a tuple of types, for the text rewrite `splat`; and the intrinsics, for `bare`.
for s in sort!(names(Base; all = true))
    isdefined(Base, s) || continue
    v = getglobal(Base, s)
    v isa Tuple && !isempty(v) && all(t -> t isa Type, v) && println("tuple\t", s, "\t", join(v, ", "))
end
println("intrinsics\t", join(sort!([string(s) for s in names(Core.Intrinsics; all = true) if getglobal(Core.Intrinsics, s) isa Core.IntrinsicFunction]), " "))
