# docs/rules/parsing.md (#3071): Interpolation calls `Base.string`, whatever `string` means around it.
# Printed by tools/typescript/src/rules.ts; change its table.
let string = x -> "local", x = 2
    println(("$x", string(x)))
end
