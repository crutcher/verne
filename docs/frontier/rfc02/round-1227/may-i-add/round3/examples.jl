# Run in each real release with no library edits.
if VERSION == v"1.12.6" || VERSION == v"1.13.5"
    import Random
    a, b = Random.MersenneTwister(1), Random.MersenneTwister(2)
    choice = which(Random.seed!, (typeof(a), typeof(b)))
    result = try
        Random.seed!(a,b) === a ? :receiver : :different
    catch err
        err isa MethodError || rethrow()
        :MethodError
    end
    @assert result === (VERSION == v"1.12.6" ? :MethodError : :receiver)
    println(VERSION, " seed ", choice.sig, " ", result)
end
if VERSION == v"1.13.5" || VERSION == v"1.14.0-rc2"
    import Dates
    isdefined(Main, :Edit) || include("check.jl")
    f = Dates.unix2datetime
    r = Tuple{Real}
    omit = VERSION == v"1.13.5" ? nothing : which(f, r)
    result = Edit.check(f, r; omit, watch=[(:applicable, Tuple{Int}, "seconds")])
    @assert applicable(f, 0) && f(0) == Dates.DateTime(1970)
    @assert result.verdict == (isnothing(omit) ? "safe" : "break")
    println(VERSION, " date ", applicable(f, 0), " ", f(0), " isolated ", result)
end
