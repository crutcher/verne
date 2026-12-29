# A local declared in a loop starts unassigned on each pass, also after a `catch`.
# Lifted by: #2091
function f()
    for i in 1:2
        local x
        try
            i == 1 && (x = 42)
            throw(i)
        catch
            println(try x catch err; typeof(err) end)
        end
    end
end
f()
