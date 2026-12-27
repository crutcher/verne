module M
end
Base.include_string(M, "token = 17\nprintln(@__FILE__)", "memory.jl")
println(M.token)
