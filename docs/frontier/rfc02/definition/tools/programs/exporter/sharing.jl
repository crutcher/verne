# Both statements hold the same array, which the first one changes.
module Shared
const values = Int[]
macro array()
    QuoteNode(values)
end
end
seen = Shared.@array
push!(seen, 11)
println(seen === Shared.@array)
println(length(Shared.@array))
