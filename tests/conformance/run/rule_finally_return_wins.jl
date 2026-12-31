# docs/rules/control.md (#3071): A `return` in `finally` replaces the value that `try` was returning.
# Printed by tools/typescript/src/rules.ts; change its table.
function f()
    try
        return 1
    finally
        return 2
    end
end
println(f())
