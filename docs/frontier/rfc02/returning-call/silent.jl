# No output, no inspection and the same return value in both helpers.
@assert VERSION == v"1.14.0-rc1"

function replace_silently(v)
    try
        rethrow(v)
    catch
        nothing
    end
end

# The observer keeps the old stack. Only the newest payload may change.
function observe(v)
    try
        throw(3)
    catch older
        try
            try
                throw(1)
            catch original
                before = current_exceptions()
                @assert length(before) == 2
                @assert replace_silently(v) === nothing
                after = current_exceptions()
                @assert length(after) == length(before)
                @assert after[1] == before[1] && after[1].exception == older == 3
                @assert after[2].backtrace == before[2].backtrace
                @assert before[2].exception == original == 1
                @assert after[2].exception == v
                rethrow()
            end
        catch outside
            outside isa Int || rethrow()
            return outside
        end
    end
end

@assert [observe(v) for v in (2, 4)] == [2, 4]
@assert isempty(current_exceptions())
