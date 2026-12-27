# Print compatibility differences without relying on Julia's formatting of errors.
module Scope
dispatch(x::Int=nothing, y=1) = :body
dispatch(::Nothing, y) = :fallback
local_value(x=(tmp=1), y=tmp) = (x, y)
assignment(x=1, y=(x+=1), z=x) = (x, y, z)
capture(x=1, y=(() -> x), z=(x=2)) = (x, y(), z)
for f in (dispatch, local_value, assignment, capture)
    result = try
        f()
    catch e
        typeof(e)
    end
    println(nameof(f), " => ", result)
end
end
