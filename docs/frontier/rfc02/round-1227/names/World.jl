# Look only in B before adding the export's definition.
module A
    export vx
end
module B
    using ..A
end
module C
    using ..A
end
println(VERSION)
println("first B  ", isdefined(B, :vx))
w = Base.get_world_counter()
@eval A const vx = 11
println("old B C  ", (Base.invoke_in_world(w, isdefined, B, :vx),
                      Base.invoke_in_world(w, isdefined, C, :vx)))
println("now B C  ", (isdefined(B, :vx), isdefined(C, :vx)))
