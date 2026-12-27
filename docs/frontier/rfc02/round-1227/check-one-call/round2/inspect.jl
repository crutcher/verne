# Read the proposals. Do not execute the sampled calls here.
include("picking.jl")
for i in 1:20
    t = Picking.ticket(i)
    ci,rt = only(code_typed(t.f,t.tt.parameters[2:end] |> Tuple))
    println(i, " ", t.f, " statements ",length(ci.code), " return ",rt)
    for (j,s) in enumerate(ci.code[1:min(end,9)])
        println("   ",j," ",first(repr(s),122))
    end
end
