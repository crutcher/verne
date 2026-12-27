# Small constant bodies make a successful method visible by its return tag.
VERSION == v"1.14.0-rc2" || error("Use Julia 1.14.0-rc2")
function check_ambiguity(f, args...; world=nothing)
    try
        isnothing(world) ? f(args...) : Base.invoke_in_world(world, f, args...)
    catch err
        err isa MethodError && err.f === f && occursin("ambiguous", sprint(showerror, err)) || rethrow()
        return
    end
    error("Expected an ambiguous call")
end

repair(::Integer, ::Any) = :left
repair(::Any, ::Integer) = :right
repair(::Int64, ::Integer) = :client
@assert repair(Int64(1), Int64(1)) === :client
check_ambiguity(repair, true, true)
repair(::Integer, ::Integer) = :added
@assert repair(Int64(1), Int64(1)) === :client
@assert repair(true, true) === :added
println("Intersection keeps the client and fixes the ambiguity")

# The very same isolated answer can mask a change with one extra method.
alone(::Integer, ::Any) = :left
alone(::Any, ::Integer) = :right
together(::Integer, ::Any) = :left
together(::Any, ::Integer) = :right
together(::Integer, ::Integer) = :client
const before = Base.get_world_counter()
alone(::Int64, ::Any) = :added
together(::Int64, ::Any) = :added
struct Later <: Integer end
const args = (Int64(1), Later())
check_ambiguity(alone, args...; world=before)
check_ambiguity(alone, args...)
@assert Base.invoke_in_world(before, together, args...) === :client
check_ambiguity(together, args...)
println("Library alone stays ambiguous but the client loses its call")

# Each author owns a slot. The concrete call has only client values.
module API
abstract type Family end
f(x, y) = :fallback
end
struct Mine <: API.Family end
API.f(::Any, ::Mine) = :client
@assert API.f(Mine(), Mine()) === :client
@eval API f(::Family, ::Any) = :library
check_ambiguity(API.f, Mine(), Mine())
println("An owned abstract argument can still break a client")

# Reserving a signature matters. Redefining it takes the client's calls.
overwrite(::Int64) = :client
@assert overwrite(Int64(1)) === :client
overwrite(::Int64) = :replacement
@assert overwrite(Int64(1)) === :replacement
println("Overwrites must be checked as removals")

# The finite oracle in verify.ts has two concrete children of Any.
# Verify the two relations used there, without compiling all the tables.
struct L end
struct Future end
let names = (Any, L, Future), fits = 0, comparisons = 0
    under(x, y) = y === Any || x === y
    pair(x, y) = under(x[1], y[1]) && under(x[2], y[2])
    for s in Iterators.product(names, names)
        for x in Iterators.product((L, Future), (L, Future))
            @assert (Tuple{x...} <: Tuple{s...}) == pair(x, s)
            fits += 1
        end
        for t in Iterators.product(names, names)
            if all(i -> under(s[i], t[i]) || under(t[i], s[i]), 1:2)
                @assert Base.morespecific(Tuple{s...}, Tuple{t...}) == (s != t && pair(s, t))
                comparisons += 1
            end
        end
    end
    println(fits, " fits and ", comparisons, " ordered comparisons on overlapping signatures")
end
