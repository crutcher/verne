# Find the first lookup of a set key. Compare the example and one neighbour.
include("../../../definition/tools/export.jl")
Export.begin_the_world()
function path(second)
    function see(st)
        fr = st.frames[end]
        if fr.code.method.name === :hashindex && fr.pc == 1
            k, sz = fr.slots[2:3]
            println("first hashindex at ", st.run.steps, " key ", k, " length ",sz," bucket ",Base.hashindex(k,sz)[1])
        elseif fr.code.method.name === :isslotempty && fr.pc == 1
            println("first isslotempty at ", st.run.steps, " index ",fr.slots[3])
            throw(Export.K.Stop("recorded"))
        end
    end
    try
        Export.K.run(see, issetequal, Any[[1,2],second],Export.WORLD[])
    catch err
        err isa Export.K.Stop || rethrow()
    end
end
path([2,1])
path([3,1])
