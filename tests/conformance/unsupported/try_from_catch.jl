# A throw from a `catch` block leaves that `try`; the earlier exception stays beneath it until a `catch` ends.
# Lifted by: #2091
function inner()
    try
        throw(:a)
    catch
        throw(:b)
    end
end
function show_stack()
    s = current_exceptions()
    println(length(s), " ", s[1].exception, " ", s[length(s)].exception)
end
try
    throw(:root)
catch
    try
        inner()
    catch e
        println(e)
        show_stack()
    end
    show_stack()
end
println(length(current_exceptions()))
