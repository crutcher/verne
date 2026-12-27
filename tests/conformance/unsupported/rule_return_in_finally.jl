# docs/rules/control.md (#3071): A `return` in `finally` makes the error disappear.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2091
function f()
    try
        error("lost")
    finally
        return 2
    end
end
println(f())
