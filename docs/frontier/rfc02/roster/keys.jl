# Record numbering and eligible keys separately from the control. The
# independent Julia never reads the numbers or the control’s answers.
using Serialization
open("names.tsv", "w") do io
    for (i, n) in enumerate(Export.DECLARED)
        println(io, i - 1, '\t', n.module, '\t', n.name)
    end
end

function portable(t)
    t isa Union{Int,Bool,Symbol} && return true
    t isa DataType || return false
    first(Base.fullname(t.name.module)) in (:Base, :Core) || return false
    # A single leading # is the normal name of a function's type.
    occursin('#', lstrip(string(t.name.name), '#')) && return false
    all(portable, t.parameters)
end
function eligible(tt)
    isconcretetype(tt) && !Base.has_free_typevars(tt) && portable(tt) || return false
    ft = tt.parameters[1]
    ft <: Function && Base.issingletontype(ft) && parentmodule(ft) === Base || return false
    f = ft.instance
    n = nameof(f)
    !startswith(string(n), '#') && isdefined(Base, n) && getglobal(Base, n) === f
end

if ARGS[2] == "script"
    cached = Base.IdSet{Any}()
    for d in values(Export.K.CODES)
        union!(cached, keys(d))
    end
    pool = Type[tt for (p, qs) in Export.asked_calls if isempty(p.why)
                for tt in qs if tt in cached && eligible(tt)]
    serialize("pool.jls", pool)
    println(length(pool), " eligible keys")
end

# Control only. A clean process can see a different method table.
# Also check that each selected match is visible in the export world.
# Julia can keep dead entries in the table. Ask for the whole family
# there to avoid hiding a method behind a more specific one.
Base.include(@__MODULE__, joinpath(@__DIR__, "questions.jl"))
function control(id, queries)
    old = Method[]
    world = Export.WORLD[]
    Base.visit(Core.methodtable) do m
        m.primary_world <= world && push!(old, m)
    end
    unique!(old)
    visible = IdDict{Any,Set{Method}}()
    open("control.tsv", "w") do io
        for q in queries
            f = q.parameters[1]
            family = get!(visible,f) do
                Set{Method}(mm.method for mm in Base._methods_by_ftype(
                    Tuple{f,Vararg{Any}}, -1, world))
            end
            for m in old
                q <: m.sig && m in family && println(io, q, '\t', m.sig)
            end
        end
    end
    if id in ("Sparse", "Full")
        seen = [i for (i,q) in enumerate(queries)
                if any(d -> haskey(d,q), values(Export.K.CODES))]
        @assert seen == (id == "Sparse" ? (1:10:91) : (1:100))
        write("observed.txt", join(seen, " ") * "\n")
    end
end
let id = first(splitext(ARGS[3]))
    control(id, ARGS[2] == "script" ? deserialize("pool.jls") : questions(id))
end
