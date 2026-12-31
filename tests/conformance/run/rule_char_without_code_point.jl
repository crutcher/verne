# docs/rules/parsing.md (#3071): A `Char` converts to a number exactly when it has a code point.
# Printed by tools/typescript/src/rules.ts; change its table.
println(Int('\ud800'))
try
    println(Int('\xff'))
catch
    println("Int('\\xff') throws")
end
