# docs/rules/control.md (#3071): The `else` of a `try` doesn't run when the `try` block returns.
# Printed by tools/typescript/src/rules.ts; change its table.
function f()
    try
        return 1
    catch
        return 2
    else
        print("else ran ")
    end
end
println(f())
