using Random
function draw()
    rng = Random.Xoshiro(37)
    files = ["int.jl","intfuncs.jl","bool.jl","checked.jl","operators.jl","number.jl","promotion.jl"]
    nameset = sort!(names(Base), by=string)
    chosen, extra = [], []
    used = Base.IdSet{Method}()
    for (t,n,goal) in [(Int64,1,3),(Int64,2,4),(Bool,1,1),(Bool,2,2)]
        candidates = []
        for name in nameset
            Base.isexported(Base, name) && isdefined(Base, name) || continue
            f = getfield(Base, name)
            f isa Function && nameof(f) == name || continue
            name in (:abs,:checked_abs,:sign,:checked_neg) && continue
            m = try which(f, Tuple{ntuple(_->t, n)...}) catch; continue end
            m.isva && continue
            basename(string(m.file)) in files || continue
            size = length(Base.uncompressed_ast(m).code)
            size <= 24 && push!(candidates, (;name, f, m, size, t, n))
        end
        println("eligible ",t," × ",n," = ",length(candidates))
        k = 0
        for a in shuffle!(rng, candidates)
            a.m in used && continue
            if k < goal
                push!(chosen, a)
                push!(used, a.m)
                k += 1
            else
                push!(extra, a)
            end
        end
    end
    for a in extra
        length(chosen) == 10 && break
        a.m in used && continue
        push!(chosen, a)
        push!(used,a.m)
    end
    @assert length(chosen) == 10
    for (i,a) in enumerate(chosen)
        println(i, " ", a.name, " ", a.t, " × ", a.n, "  ", a.size, "  ", a.m.file, ":", a.m.line)
    end
    chosen
end
abspath(PROGRAM_FILE) == @__FILE__() && draw()
