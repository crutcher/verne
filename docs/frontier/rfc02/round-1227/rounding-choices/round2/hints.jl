# The Julia interpreter suggests which branches can be shared. The proof
# has to check its suggestions against the actual machine states.
include("panel.jl")
include(ARGS[1])
function suggest(test)
    split = BitSet()
    function walk(prefix)
        path = Char[]
        next = String[]
        _, threw, result = Toy.run(test, Any[], Base.get_world_counter()) do st
            fr = last(st.frames)
            fr.pc == 1 && fr.slots[1] === muladd || return
            x, y, z = fr.slots[2:4]
            x isa Float64 && y isa Float64 && z isa Float64 || return
            i = length(path) + 1
            a, b = x*y+z, fma(x, y, z)
            if a !== b
                push!(split, i)
                i > length(prefix) && push!(next, join(path)*"F")
            end
            push!(path, i <= length(prefix) ? prefix[i] : 'S')
            # The alternative supplies the correctly rounded result of
            # this muladd to the caller. Leave all other calls alone.
            last(path) == 'F' && Toy.return!(st, b)
        end
        println(test, " ", join(path), threw ? " threw " : " returned ", result)
        foreach(walk, next)
        length(path)
    end
    n = walk("")
    join(i in split ? '*' : '=' for i in 1:n)
end

open(ARGS[2], "w") do io
    for t in (t001,t002,t003,t004,t005,t006,t007,t008,t009,t010)
        println(io, suggest(t))
    end
end
