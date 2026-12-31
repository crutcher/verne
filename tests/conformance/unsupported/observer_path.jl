# A backtrace shows whether a call was inlined (#4037): `calls` has the callee's frame, `inlined` the same
# code without it. Julia prints "true false".
# Lifted by: #3825
struct Inner <: Exception end
@noinline deep(x) = x > 0 ? throw(Inner()) : x
@noinline calls(x) = deep(x) + 0
@noinline inlined(x) = (x > 0 ? throw(Inner()) : x) + 0
function passed(f)
    try
        f(1)
    catch
        any(fr -> fr.func === :deep, stacktrace(catch_backtrace()))
    end
end
println(passed(calls), " ", passed(inlined))
