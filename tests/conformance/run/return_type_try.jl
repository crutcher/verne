# A `return` leaves every `try` block of the method before its value is converted to the declared return
# type, so the method doesn't catch a failed conversion: its caller does.
f()::Bool = try return 2 catch; true end
println(try f() catch; "caller" end)

# `finally` replaces the result, and the pending value is never converted.
over()::Bool = try return 2 catch; print("caught ") finally return true end
println(over())

nested()::Bool = try try return 2 catch; print("inner "); true end catch; print("outer "); true end
println(try nested() catch; "caller" end)

labelled()::Bool = try
    try return 2 catch; print("inner "); 3 finally print("fin1 ") end
catch
    print("outer "); true
finally
    print("fin2 ")
end
println(try labelled() catch; "caller" end)

# From a `catch` block, inside another `try`.
from_catch()::Bool = try try error("a") catch; return 2 end catch; true end
println(try from_catch() catch; false end)

function in_loop()::Int
    for i in 1:3
        try
            return 1.5
        catch
            print("caught ", i, " ")
        end
    end
    0
end
println(try in_loop() catch; "caller" end)

# A conversion the program writes is part of the operand, which the handler covers.
written()::Bool = try return convert(Bool, 2) catch; true end
println(written())
operand()::Int = try return error("x") catch; 7.0 end
println(operand())

# A value without `return` is converted after the `try`.
implicit()::Bool = try 2 catch; true end
println(try implicit() catch; false end)

# A conversion that succeeds, through each way out.
ok(k)::Float64 = try
    k == 1 && return 1
    k == 2 && error("b")
    3
catch
    return 2
finally
    print("fin ")
end
println(ok(1), " ", ok(2), " ", ok(3))

# A closure's return type is its own.
function outer()
    h(x)::Int = try return x catch; 7 end
    h(1.5)
end
println(try outer() catch; "caller" end)

# `else`, outside the handler already.
after()::Int = try 1 catch; 2 else return 1.5 finally print("fin ") end
println(try after() catch; "caller" end)

# A bare `return` converts `nothing`.
function bare()::Nothing
    try
        return
    catch
        print("caught ")
    end
end
println(bare())
