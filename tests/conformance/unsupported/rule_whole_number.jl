# docs/rules/parsing.md (#3071): The imaginary unit must end the number, even when there's no real part.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2612
println(tryparse(Complex{Int}, "3ixyz"))
