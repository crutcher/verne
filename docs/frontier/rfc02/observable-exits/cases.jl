@assert VERSION == v"1.14.0-rc1"
# Check supported scope changes separately from the internal field experiment.
include(only(ARGS))
@assert t101() == ((7,7),0)
@assert t102() == (1,false,0)
@assert t106() == (3,true,0)

# A program can catch an explicitly constructed exception. This is
# independent of whether the engine can run out of stack or fuel.
caught = try
    throw(StackOverflowError())
    false
catch e
    e isa StackOverflowError
end
@assert caught

# A nested function introduces a local label. It should have no
# influence on an outer jump, yet it changes what the lowerer accepts.
function masked()
    log = Int[]
    try
        g() = begin
            @label done
            0
        end
        @goto done
    finally
        push!(log, 1)
    end
    @label done
    push!(log, 2)
    log
end
control = Meta.lower(Main, :(function plain()
    try
        @goto done
    finally
        1
    end
    @label done
    2
end))
@assert control.head == :error
@assert masked() == [2]
println("Jump rejected without nested label. With it, only 2 survives.")

# The same caller and method table select different length methods when
# the initial global changes.
struct S end
Base.length(::S) = 3
s = S()
read_length() = length(s)
@assert read_length() == 3
s = (1,)
@assert read_length() == 1

# A shortcut for inequality also relies on the operations it calls.
# A local comparison refuses a shortcut based only on the operand types.
module Compare
import Base: !=
struct Token
    value::Int
end
Base.:(==)(x::Token, y::Token) = true
@assert !(Token(1) != Token(2))
end
println("Same length caller, different globals: 3 then 1. Nested equality can change inequality.")
