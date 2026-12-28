# Record move counts, repeated control locations and primitive use on
# concrete vectors. Repetition is a diagnostic, not a nontermination test.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export
function sample(f,key,n)
    given = () -> Any[c=='V' ? collect(Int64, 1:n) : c=='U' ? UInt64(2) : 2 for c in key]
    p = Export.Program(f,given)
    Export.try_out!(p)
    if !isempty(p.why) || !isempty(p.note)
        return (string("SKIP ",p.why,p.note),String[],String[])
    end
    events = String[]
    backs = String[]
    Export.K.run(p.f, p.given(), Export.WORLD[]) do st
        fr = st.frames[end]
        expr = fr.code.info.code[fr.pc]
        if expr isa Core.GotoNode && expr.label<=fr.pc
            push!(backs,string(fr.code.method.name,"@",basename(string(fr.code.method.file)),":",fr.code.method.line))
        elseif expr isa Expr && expr.head == :call
            callee = try Export.K.value(fr,expr.args[1]) catch; nothing end
            if callee isa Core.Builtin
                push!(events,string(nameof(callee)))
            end
        end
    end
    (string(p.steps,p.ended[1] ? string("/",typeof(p.ended[2])) : ""), backs,events)
end
function main()
    for v in (Int64[], Int64[37])
        z = zero(v)
        println("# rc1 zero length ",length(v)," aliases ", (v === z, v.ref.mem === z.ref.mem))
    end
    Export.begin_the_world()
    Export.begin_with_the_known()
    for l in eachline(ARGS[1])
        startswith(l,"#") && continue
        i,name,k = split(l,'\t')
        f = getglobal(Base,Symbol(name))
        try
            trials = [sample(f,k,n) for n in (0,1,2,4,8)]
            times = join(first.(trials)," ")
            bs,es = trials[end][2:3]
            counts(items) = join(["$b×$(count(==(b),items))" for b in unique(items)]," ")
            reason = any(t->startswith(t[1],"SKIP"),trials) ? "export" :
                     !isempty(bs) ? "backedge" :
                     any(t->"memorynew" in t[3],trials) ? "allocation" :
                     any(t->count(==("memoryrefnew"),t[3])>1,trials) ? "multiple addresses" : "try"
            println(i," ",name," ",k," ",reason," ",times," | ",counts(bs)," | ",counts(filter(x->occursin("memory",x),es)))
        catch
            println(stderr, "probe failed for ", i, " ", name)
            rethrow()
        end
    end
end

main()
