# A method reads the declared parameter even when the field holds an Int.
# The inner default constructor (#1703) makes it; `parameter` reads `T` from the call's type (#1503).
struct Box{T}
    value::T
end
parameter(b::Box{T}) where T = T
println(parameter(Box{Number}(1)))
