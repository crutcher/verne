# A `const` field of an immutable struct (#3211) is rc1's error, before the type is defined.
struct Point
    const x::Int
    y::Int
end
