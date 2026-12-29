# A TypeVar as a supertype (#3249).
const tv = TypeVar(:T)
struct R <: tv end
