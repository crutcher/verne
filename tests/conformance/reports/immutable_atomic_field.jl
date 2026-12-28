# An `@atomic` field of an immutable struct (#3307) is rc2's error, before the type is defined. The first
# marked field decides: here `@atomic`, though a later field is `const`.
struct Point
    x::Int
    @atomic y::Int
    const z::Int
end
