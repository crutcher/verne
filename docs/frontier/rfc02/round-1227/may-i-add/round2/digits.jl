# Load the integer type used by Julia's own tests. Add both valid bounds,
# one at a time, from its defining module. No method is replaced.
include(joinpath(Sys.BINDIR, "..", "share", "julia", "test", "testhelpers", "EvenIntegers.jl"))
const E = EvenIntegers.EvenInteger{Int8}
const a = E[]

function trial(base)
    try
        digits!(a, 0; base) === a ? :same : :different
    catch err
        err isa ArgumentError && occursin("too small for base", sprint(showerror, err)) || rethrow()
        :ArgumentError
    end
end
function showcase()
    println((applicable(typemax, E), applicable(typemin, E)), " ",
            Base.hastypemax(E), " 127=", trial(127), " 128=", trial(128))
end

order = only(ARGS)
@assert order in ("HL", "LH")
showcase()
for bound in order
    if bound == 'H'
        @eval EvenIntegers Base.typemax(::Type{EvenInteger{Int8}}) = EvenInteger(Int8(126))
    else
        @eval EvenIntegers Base.typemin(::Type{EvenInteger{T}}) where T<:Union{Int8,Int16} = EvenInteger(typemin(T))
    end
    Base.invokelatest(showcase)
end

# The same formula for the byte types overlaps the signed pair at Int8.
lower(T) = which(typemin, (Type{EvenIntegers.EvenInteger{T}},))
signed_pair = lower(Int8)
@eval EvenIntegers Base.typemin(::Type{EvenInteger{T}}) where T<:Union{Int8,UInt8} = EvenInteger(typemin(T))
@assert Base.isambiguous(signed_pair, lower(UInt8))
showcase()

# The low digit fits. Observe the vector after conversion of the high digit fails.
v = fill(E(Int8(0)), 2)
try
    digits!(v, Int8(12); base=Int8(10))
catch err
    err isa ArgumentError || rethrow()
    println(err, " after ", Int.(v))
end
