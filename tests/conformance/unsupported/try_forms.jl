# Each form of `try` gives the value of the arm that ran, `nothing` for an empty arm.
# Lifted by: #2091
println(try 42 catch e; -1 end)
println(try throw(:boom) catch e; e end)
println(try throw(:ignored) catch _; :placeholder end)
println(try throw(:bare) catch; :bare end)
println((try throw(:empty) catch; end) === nothing)
println((try catch; :not_thrown end) === nothing)
