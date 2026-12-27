# The numbered entry points run in order in a new process.
include("variables.jl")

function results()
    calls = sort(filter(n -> occursin(r"^t\d+$", String(n)), names(Main; all=true)))
    @assert length(calls) == 25
    for (i, name) in enumerate(calls)
        @assert String(name) == "t" * lpad(string(i), 3, '0')
        x = getglobal(Main, name)()
        @assert x isa Bool
        print(Int(x))
    end
    println()
end
results()
