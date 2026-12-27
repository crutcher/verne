try
    include("resources/fail.jl")
catch
    println(isdefined(Main, :saved))
    println(isdefined(Main, :skipped))
end
println(isdefined(Main, :saved))
println(isdefined(Main, :skipped))
