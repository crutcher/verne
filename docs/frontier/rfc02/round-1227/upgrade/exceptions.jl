# Reuse the Printf capture and its checks on the complete table. Simulate
# each of three single additions with today's types, on fresh functions.
include("showerror.jl")
using REPL, StyledStrings, LinearAlgebra

struct ProbeIO <: IO end
const samples = (
    StyledStrings.StyledMarkup.MalformedStylingMacro("example",
        fieldtype(StyledStrings.StyledMarkup.MalformedStylingMacro, 2)()),
    REPL.LimitIOException(1),
    LinearAlgebra.SingularException(1))
const targets = typeof.(samples)
const binary = filter(m -> m.nargs == 3, snapshot(Base.showerror)[2])
second(m) = m.sig.parameters[3]
@assert all(t -> count(m -> second(m) === t, binary) == 1, targets)
open(joinpath(only(ARGS), "errors.tsv"), "w") do io
    for m in binary
        t = second(m)
        println(io, join((t, t === Any ? "-" : supertype(t), t in targets), '\t'))
    end
end

function trial(err, withclient, warm)
    # For this type, only the fallback and the target can apply. Reproduce
    # their signatures with distinct tags, without mutating Base.
    T = typeof(err)
    @assert Set(second(m) for m in binary if T <: second(m)) == Set((Any, T))
    @assert Set(second(m) for m in binary if FreshError <: second(m)) == Set((Any,))
    name = gensym()
    @eval $name(::IO, ::Any) = :fallback
    if withclient
        @eval $name(::ProbeIO, ::Exception) = :client
    end
    f = Base.invokelatest(getglobal, Main, name)
    oldworld = Base.get_world_counter()
    was = withclient ? :client : :fallback
    if warm
        @assert Base.invokelatest(f, ProbeIO(), err) === was
    end
    @eval $name(::IO, ::$T) = :added
    got = try
        Base.invokelatest(f, ProbeIO(), err)
    catch ex
        ex isa MethodError && ex.f === f && occursin("ambiguous", sprint(showerror, ex)) || rethrow()
        :ambiguous
    end
    @assert got === (withclient ? :ambiguous : :added)
    @assert Base.invoke_in_world(oldworld, f, ProbeIO(), err) === was
    @assert Base.invoke_in_world(oldworld, f, ProbeIO(), FreshError()) === was
    @assert Base.invokelatest(f, ProbeIO(), FreshError()) === was
end
for err in samples, withclient in (true, false), warm in (true, false)
    trial(err, withclient, warm)
end
println(length(binary), " binary methods. Three additions replayed with and without client and prior call.")
