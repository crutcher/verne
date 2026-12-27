# An ordinary module sees Base and has local include and eval.
module A end
println(isdefined(A, :Int), " ", isdefined(A, :println))
println(isdefined(A, :include), " ", isdefined(A, :eval))
