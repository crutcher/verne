# A Union as a supertype (#3249).
const U = Union{Int, Int8}
struct R <: U end
