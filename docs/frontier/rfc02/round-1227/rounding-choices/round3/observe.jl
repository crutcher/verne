# This interpreter supplies candidate branches. It is no proof checker.
include("scalar.jl")
include(ARGS[2])
function watch(f, expected)
    todo = [""]
    runs = calls = changes = 0
    while !isempty(todo)
        runs == 64 && return (runs, calls, changes, "cap")
        chosen = pop!(todo)
        runs += 1
        path = Char[]
        steps, threw, answer = Toy.run(f, Any[], Base.get_world_counter()) do st
            st.run.steps > (length(ARGS) == 3 ? 400000 : 80000) && throw(Toy.Stop("cap"))
            fr = last(st.frames)
            fr.pc == 1 && fr.slots[1] === muladd && length(fr.slots)>=4 || return
            a,b,c = fr.slots[2:4]
            a isa Float64 && b isa Float64 && c isa Float64 || return
            i = length(path)+1
            separate, fused = a*b+c, fma(a,b,c)
            if separate !== fused
                changes += 1
                i > length(chosen) && push!(todo,join(path)*"F")
            end
            push!(path, i<=length(chosen) ? chosen[i] : 'S')
            last(path)=='F' && Toy.return!(st,fused)
        end
        calls = max(calls, length(path))
        threw && return (runs, calls, changes, "threw")
        string(answer)==expected || return (runs, calls, changes, "diff:"*join(path))
    end
    (runs, calls, changes, "agree")
end
function trace(root)
    open(joinpath(root,length(ARGS) == 3 ? "retry.tsv" : "watch.tsv"),"w") do io
        for line in eachline(joinpath(root,"ref.tsv"))
            src,file,num,expected,op,raw = split(line,'\t';limit=6)
            expected in ("true","false") || continue
            length(ARGS) == 3 && (src,file,num) != ("test","complex.jl","424") && continue
            ex=pick(raw)
            f=Core.eval(Main,:(()-> $ex))
            output=try
                watch(f,expected)
            catch e
                (0,0,0,string(nameof(typeof(e)), " ", sprint(showerror,e)))
            end
            println(io,join((src,file,num,output...),'\t'))
        end
    end
end
trace(ARGS[1])
