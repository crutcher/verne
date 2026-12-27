# Capture all declarations, including ones absent from a MethodList.
# Refuse the whole projection if a possible competitor cannot be represented.
VERSION == v"1.14.0-rc2" || error("Use Julia 1.14.0-rc2")
length(ARGS) == 1 || error("Give a scratch directory")
require_readable(ok, reason) = ok || error("unknown for all patterns: " * reason)
function snapshot(f)
    w = Base.get_world_counter()
    entries = Method[]
    Base.visit(Core.methodtable) do m
        t = Base.unwrap_unionall(m.sig)
        require_readable(t isa DataType && t.name === Tuple.name && !isempty(t.parameters),
                         "unrecognized method head")
        h = t.parameters[1]
        if h !== typeof(f)
            require_readable(!(h isa TypeVar || Base.isvarargtype(h)) &&
                typeintersect(typeof(f), h) === Union{}, "possible additional callable")
            return
        end
        ps = t.parameters
        require_readable(t === m.sig && !m.isva && length(ps) in (3,4) && ps[2] === IO &&
            (length(ps) == 3 || ps[4] === Any), "unsupported signature $(m.sig)")
        a = ps[3]
        require_readable(a === Any || (a isa DataType && isconcretetype(a) &&
            isempty(a.parameters) && supertype(a) in (Exception,Core.WrappedException)),
            "unsupported exception $a")
        require_readable(m.primary_world <= w, "entry is too new")
        push!(entries, m)
    end
    require_readable(length(unique(m.sig for m in entries)) == length(entries),
                     "replacement or duplicate signature")
    # A discrepancy here needs a lifetime or coverage audit.
    require_readable(Set(entries) == Set(methods(f)), "inconsistent views of the table")
    return w, sort!(entries, by=m->(m.primary_world, string(m.sig)))
end

const old, before = snapshot(Base.showerror)
using Printf
const new, after = snapshot(Base.showerror)
const E = Printf.InvalidFormatStringError
require_readable(length(before) == 49 && length(after) == 50 && issubset(before, after),
                 "unexpected edit")
const added = only(setdiff(after, before))
require_readable(added.sig === Tuple{typeof(showerror), IO, E} &&
    added.module === Printf && added.primary_world > old, "unexpected new method")
require_readable(supertype(E) === Exception && supertype(Core.WrappedException) === Exception &&
    supertype(IOStream) === IO && isconcretetype(IOStream) && isempty(IOStream.parameters) &&
    supertype(IO) === Any && supertype(Exception) === Any, "unexpected hierarchy")
const entries = [before; added]
const number = Dict(m=>i-1 for (i,m) in enumerate(entries))

function selected(world, args)
    sig = Tuple{typeof(showerror),args...}
    m = Base._which(sig; world, raise=false)
    require_readable(m !== nothing && haskey(number, m.method), "unreadable choice at $sig")
    return number[m.method]
end
function capture(dir)
    open(joinpath(dir, "METHODS.tsv"), "w") do io
        println(io, "id\tstage\tarity\tsecond\tparent\tmodule\tsource\tline")
        for (i,m) in enumerate(entries)
            t = m.sig.parameters[3]
            parent = t === Any ? "-" : string(supertype(t))
            println(io, join((i-1, m === added ? "added" : "base", m.nargs-1, t, parent,
                m.module, basename(string(m.file)), m.line), '\t'))
        end
    end
    # One row per distinct second-slot leaf, plus a residual type and
    # a non-exception. No signature tests the third slot.
    leaves = unique(m.sig.parameters[3] for m in entries if m.sig.parameters[3] !== Any)
    open(joinpath(dir, "LIBRARY.tsv"), "w") do io
        println(io, "second\told2\tnew2\told3\tnew3")
        for t in [leaves; FreshError; Int64]
            scores = [selected(world, args) for args in ((IOStream,t), (IOStream,t,Vector{Any}))
                      for world in (old,new)]
            require_readable((scores[1] != scores[2]) == (t === E) &&
                scores[3] == scores[4], "unexpected selection for $t")
            println(io, join([string(t); string.(scores)], '\t'))
        end
    end
    # Actually call both methods, with the new exception in the old
    # table as well. Also observe a body change under the same outer method.
    open(joinpath(dir, "PRINTED.tsv"), "w") do stream
        println(stream, "stage\tarity\tmethod\tprinted")
        for (label,world) in (("base",old), ("added",new)), n in 2:3
            buf = IOBuffer()
            err = E("example", "%q", 1, 2)
            args = n == 2 ? (buf,err) : (buf,err,Any[])
            Base.invoke_in_world(world, showerror, args...)
            println(stream, join((label,n,selected(world,typeof.(args)),repr(String(take!(buf)))), '\t'))
        end
    end
end
struct FreshError <: Exception end
capture(only(ARGS))
