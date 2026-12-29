# Load each case at top level in a fresh namespace. Write the result of
# each comparison before starting the next, including failed observations.
function check(path)
    pair = Base.include_string(Module(), read(path, String), path)
    pair isa Tuple && length(pair)==2 || error("expected a pair")
    a, b = pair
    (Base.invokelatest(isequal, a, b) ? "equal" : "different",
     Base.invokelatest(repr, a), Base.invokelatest(repr, b))
end

function showrow(io, fields)
    println(io, join((replace(f, '\t'=>" ", '\r'=>" ", '\n'=>" ") for f in fields), '\t'))
    flush(io)
end
open(ARGS[2], "w") do out
    for id in eachline(ARGS[1])
        path = joinpath(dirname(ARGS[1]), id * ".jl")
        try
            showrow(out, (id, check(path)...))
        catch e
            showrow(out, (id, "error", sprint(showerror, e), ""))
        end
    end
end
