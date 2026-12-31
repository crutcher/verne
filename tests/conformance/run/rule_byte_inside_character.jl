# docs/rules/parsing.md (#3071): A string is indexed by bytes, and not every byte starts a character.
# Printed by tools/typescript/src/rules.ts; change its table.
s = "αx"
println(codeunit(s, 2))
try
    println(s[2])
catch
    println("s[2] throws")
end
