# `const` fixes which object a name means, not what is in it: a change through another name is seen
# (manual, Scope of Variables, "Constants").
mutable struct Counter
    count::Int
end

const counter = Counter(4)
read_count() = counter.count

function bump!(alias)
    alias.count += 1
end

println(read_count())
bump!(counter)
println(read_count())
