# docs/rules/order.md (#3071): A dotted chain joins its comparisons with `Base`'s `&`, whatever `&` means around it.
# Printed by tools/typescript/src/rules.ts; change its table.
let (&) = (x, y) -> false
    println((1 .< 2 .< 3, true & true))
end
