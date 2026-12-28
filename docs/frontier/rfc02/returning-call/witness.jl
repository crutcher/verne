@assert VERSION == v"1.14.0-rc1"
# Run with Julia 1.14.0-rc1, -O1 --startup-file=no --threads=1.
# The helper returns normally. The caller still holds its original local.
function change()
    try
        rethrow(2)
    catch inner
        return inner
    end
end

function example()
    try
        try
            throw(1)
        catch original
            println(change())
            println(original)
            rethrow()
        end
    catch last
        println(last)
    end
end

example()
