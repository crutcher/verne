# A rejected call must fail at the probed method, not in a callee.
function call(f, xs...)
    try
        Base.invokelatest(f, xs...)
    catch e
        e isa MethodError && e.f === f || rethrow()
        occursin("is ambiguous", sprint(showerror, e)) ? :ambiguous : :MethodError
    end
end
