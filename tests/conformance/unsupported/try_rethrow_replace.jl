# `rethrow(x)` replaces the exception being handled, where `throw(x)` adds one above it.
# Lifted by: #2091
function handle(again)
    try
        try
            throw(:first)
        catch
            again ? rethrow(:second) : throw(:second)
        end
    catch e
        s = current_exceptions()
        println(e, " ", length(s), " ", s[1].exception)
    end
end
handle(true)
handle(false)
