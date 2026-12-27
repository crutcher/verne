# Trace only the isolated calls that don't touch the host's files or environment.
include("picking.jl")
include("guards.jl")
include("nested.jl")
include("../../../definition/tools/export.jl")
const E = Export
function survey(t)
    seen = Ref(false)
    function watch(st)
        st.run.steps < 30000 || throw(E.K.Stop("30000 steps, edge $(seen[])"))
        collect_call(t.i,st)
        if length(st.frames) == 2 && st.frames[1].code.method === t.m &&
           st.frames[2].code.method === t.mark && st.frames[1].pc == t.pc
            seen[] = true
        end
    end
    steps,threw,v = E.K.run(watch, t.f, copy(t.args), E.WORLD[])
    p = E.Program(t.f, () -> copy(t.args))
    E.try_out!(p)
    println(t.i, " edge ",seen[], " ", steps, " ",threw ? "throws " : "returns ",typeof(v),
            " ", isempty(p.why) ? p.note : p.why)
    flush(stdout)
end
E.begin_the_world()
E.begin_with_the_known()
for i in 1:20
    i in (5,11,15) && continue
    try
        survey(Picking.ticket(i))
    catch e
        println(i," stopped ", first(sprint(showerror,e),150))
    end
end
isempty(ARGS) || save_calls(only(ARGS))
