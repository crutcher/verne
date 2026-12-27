# A bare module sees Core exports and lacks the ordinary helpers.
baremodule B end
println(isdefined(B, :Int), " ", isdefined(B, :println))
println(isdefined(B, :include), " ", isdefined(B, :eval))
