# Base does not export include. Catch Julia's error so the program runs
# to completion. Verne still refuses the missing name (#3029).
# Lifted by: #2355
baremodule B
using Base
try
    include("x.jl")
catch e
    println(e isa UndefVarError)
end
end
