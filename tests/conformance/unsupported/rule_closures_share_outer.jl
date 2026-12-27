# docs/rules/control.md (#3071): Closures made in a loop share a variable from outside the loop.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #1658, #2060
function f()
    local x
    fs = Any[]
    for i in 1:2
        x = i
        push!(fs, () -> x)
    end
    fs[1]()
end
println(f())
