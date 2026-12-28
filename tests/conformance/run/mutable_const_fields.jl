# `const` fields of a mutable struct (#3211), as Base64's and Markdown's `Buffer` has: set when an
# instance is made, and `setfield!` of one is rc1's error, by name, by position and through
# `setproperty!`, before the value's type is checked. The other fields still change.
mutable struct Buffer
    const data::Tuple{Int, Int}
    offset::Int
    size::Int
end

b = Buffer((1, 2), 0, 3)
println(b.data, " ", b.offset, " ", b.size)
b.offset = 2
b.size += 1
println(b)
try
    b.data = (3, 4)
catch e
    println(e)
end
try
    setfield!(b, :data, (5, 6))
catch e
    println(e)
end
try
    setfield!(b, 1, (7, 8))
catch e
    println(e)
end
try
    setfield!(b, :data, "not a tuple")
catch e
    println(e)
end
println(b.data)

# A `const` field without a type, and one after the others; an inner constructor sets them.
mutable struct Counter
    name
    count::Int
    const step
    Counter(name) = new(name, 0, 2)
end

c = Counter("c")
c.count += c.step
println(c)
try
    c.step = 3
catch e
    println(e)
end
try
    c.name = "d"
    println(c)
catch e
    println(e)
end

# The same definition again is the same type.
mutable struct Buffer
    const data::Tuple{Int, Int}
    offset::Int
    size::Int
end
println(typeof(b) === Buffer)

module M
mutable struct Box
    const x::Int
end
end
bx = M.Box(1)
try
    bx.x = 2
catch e
    println(e)
end
