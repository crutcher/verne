# As `own_struct_base_function.jl`: a call that no constructor takes is Julia's `MethodError`.
struct something; a::Int; end
println(something(3, 4))
