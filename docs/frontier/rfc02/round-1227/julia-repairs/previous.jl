# Read only the prevpow method from a locally supplied Julia source file.
# With no path, show how the current executable handles the examples.
module Previous
function check()
    for (a,x) in ((Int64(8),typemax(Int64)), (UInt64(4),typemax(UInt64)),
                  ((UInt128(1)<<64)+1,typemax(UInt128)))
        p = big(1)
        while p*a <= x
            p *= a
        end
        actual = prevpow(a,x)
        println("prevpow(", a, ", ", x, ") = ", actual, " expected ", p)
        isempty(ARGS) || @assert actual === typeof(a)(p)
    end
end
if !isempty(ARGS)
    source = read(only(ARGS), String)
    pos = first(findfirst("function prevpow(", source))
    method = first(Meta.parse(source, pos; mod=Base))
    Core.eval(Base, method)
end
check()
end
