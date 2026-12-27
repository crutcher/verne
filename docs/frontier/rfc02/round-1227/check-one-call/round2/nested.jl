# Count all nested entries into the selected string methods when replaying
# the other safe tickets, including repeated visits and stopped prefixes.
const nested = Tuple{Int,Int,String,Int}[]
const step_method = which(iterate,(String,Int))
const size_method = which(length,(String,))
function collect_call(i,st)
    i in (10,14) && return
    length(st.frames) >= 2 || return
    f = last(st.frames)
    f.pc == 1 || return
    m = f.code.method
    m === step_method || m === size_method || return
    f.slots[2] isa String || return
    data = String(collect(codeunits(f.slots[2])))
    if m === step_method
        push!(nested,(i,110,data,f.slots[3]::Int))
    else
        push!(nested,(i,14,data,0))
    end
end

function save_calls(file)
    open(file,"w") do io
        for (i,g,s,index) in nested
            println(io,i,'\t',g,'\t',bytes2hex(codeunits(s)),'\t',index)
        end
    end
    for g in (110,14)
        calls = filter(row -> row[2] == g,nested)
        hits = filter(row -> !isnothing(g == 110 ? lead(row[3],row[4]) : skip14(row[3])),calls)
        println("nested ",g," ",length(hits),"/",length(calls),
                " callers ",sort(unique(first.(calls)))," hits ",sort(unique(first.(hits))))
    end
end
