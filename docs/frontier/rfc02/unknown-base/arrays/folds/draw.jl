# Concrete loop selection only. Never consult a proof or an export result.
include("common.jl")
using Random
const files = split("array.jl abstractarray.jl essentials.jl multidimensional.jl indices.jl abstractarraymath.jl reducedim.jl reduce.jl arraymath.jl sort.jl set.jl abstractset.jl operators.jl collections.jl bool.jl")
const results = Union{Int,Bool,Nothing,Tuple{Int,Int}}
function trial(f,k,a)
    count = 0
    backs = Dict{Tuple{Method,Int,Int},Int}()
    _,fail,_ = T.run(f,args(k,a),Export.WORLD[]) do st
        st.run.steps >= 30000 && throw(T.Stop("limit"))
        fr = last(st.frames)
        x = fr.code.info.code[fr.pc]
        dest = edge(fr,x)
        if dest != 0
            id = (fr.code.method,fr.pc,dest)
            backs[id] = get(backs,id,0)+1
        end
        x isa Expr && x.head == :(=) && (x=x.args[2])
        if x isa Expr && x.head == :call
            g = T.value(fr,x.args[1])
            if g === Core.memoryrefget
                T.value(fr,x.args[2]).mem === a.ref.mem && (count+=1)
            elseif g === Core.memoryrefset! || g === Core.memoryrefunset!
                throw(T.Stop("write"))
            end
        end
    end
    !fail && count==length(a) ? backs : nothing
end
function single(f,k)
    for r in 1:4
        b = trial(f,k,family(5,r))
        isnothing(b) && continue
        c = trial(f,k,family(8,r))
        isnothing(c) && continue
        change = [id for id in union(keys(b),keys(c)) if get(b,id,0)!=get(c,id,0)]
        length(change)==1 || continue
        id = only(change)
        3<=get(b,id,0)<=5 && c[id]==b[id]+3 || continue
        m,pc,dest = id
        return (r,string(m.name),basename(string(m.file)),m.line,pc,dest,5-b[id])
    end
end
function pool(ks,broad=false)
    rows = []
    for s in sort!(names(Base),by=string)
        startswith(string(s),"@") && continue
        Base.isexported(Base,s) && isdefined(Base,s) || continue
        f = getglobal(Base,s)
        f isa Function && !(f isa Core.Builtin) && nameof(f)==s || continue
        for k in ks
            ts = Tuple{map(typeof,args(k,[1]))...}
            m = try which(f,ts) catch; continue end
            broad || basename(string(m.file)) in files || continue
            rt = try only(Base.return_types(f,ts)) catch; continue end
            rt !== Union{} && rt <: results || continue
            hit = try single(f,k) catch e
                e isa Union{T.Stop,T.Unwritten} || rethrow()
                nothing
            end
            isnothing(hit) && continue
            push!(rows,(s,k,hit...))
            break
        end
    end
    rows
end
function main()
    @assert VERSION==v"1.14.0-rc1"
    Export.begin_the_world()
    Export.begin_with_the_known()
    p = pool(1:7)
    length(p)<12 && (p=pool(1:11))
    length(p)<12 && (p=pool(1:11,true))
    println("# eligible ",length(p))
    shuffle!(Xoshiro(20261231),p)
    for (i,v) in enumerate(p[1:12])
        println(i,'\t',join(v,'\t'))
    end
end
abspath(PROGRAM_FILE)== (@__FILE__) && main()
