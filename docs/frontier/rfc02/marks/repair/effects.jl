# The effects of all code that is loaded: one line per specialization, its name and types and bits.
#   julia effects.jl OUT [test file ...]      with test files: what is loaded after they ran
const OUT = ARGS[1]
function dump(out)
    seen = Dict{String, UInt32}()
    Base.visit(Core.methodtable) do m
        for mi in Base.specializations(m)
            isdefined(mi, :cache) || continue
            ci = mi.cache
            while true
                if ci.owner === nothing && ci.max_world == typemax(UInt)
                    k = replace(string(m.module, '\t', m.name, '\t', mi.specTypes), '\n' => ' ')
                    get!(seen, k, ci.ipo_purity_bits)
                end
                isdefined(ci, :next) || break
                ci = ci.next
            end
        end
    end
    open(out, "w") do io
        for k in sort!(collect(keys(seen))); println(io, k, '\t', seen[k]); end
    end
end
if length(ARGS) > 1
    using Test, Random
    for f in ARGS[2:end]
        m = Module(:T); Core.eval(m, :(using Test)); Core.eval(m, :(using Random));
        try Base.include(m, abspath(f)) catch e; println("ended: ", first(sprint(showerror, e), 200)); end
    end
end
dump(OUT)
