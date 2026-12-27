# Run once with "early" and once with "late", each in a fresh process.
# The only difference before the third definition is the optional call.
VERSION == v"1.14.0-rc2" || error("Use Julia 1.14.0-rc2")
only(ARGS) in ("early", "late") || error("Use early or late")
f(::Integer) = :old
f(::Union{Int8,AbstractString}) = :client
const before = Base.get_world_counter()
if only(ARGS) == "early"
    @assert f(Int8(1)) === :client
end
f(::Union{Integer,String}) = :added
const after = Base.get_world_counter()

function report(call)
    try
        return call()
    catch err
        err isa MethodError && err.f === f && occursin("ambiguous", sprint(showerror, err)) || rethrow()
        return :ambiguous
    end
end

println(only(ARGS), "  direct=", report(() -> f(Int8(1))),
    "  latest=", report(() -> Base.invokelatest(f, Int8(1))),
    "  after=", report(() -> Base.invoke_in_world(after, f, Int8(1))),
    "  before=", report(() -> Base.invoke_in_world(before, f, Int8(1))))
const a = Tuple{typeof(f),Union{Int8,AbstractString}}
const b = Tuple{typeof(f),Integer}
const c = Tuple{typeof(f),Union{Integer,String}}
println("client/old, old/addition, client/addition in both directions  ",
    map(((x,y),) -> Base.morespecific(x,y), ((a,b),(b,a),(b,c),(c,b),(a,c),(c,a))))
