# Val has no fields, regardless of the parameter's type.
println(Union{Val{1}, Bool})
println(Union{Int64, Val{:a}})
println(Union{Val{1}, Nothing})
println(Union{Bool, Val{1}})
println(Union{Val{:a}, Int64})
println(Union{Nothing, Val{1}})
println(Union{Val{true}, Val{:a}, Int64})
