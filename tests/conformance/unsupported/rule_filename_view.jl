# docs/rules/parsing.md (#3071): A view of a string can serve as the filename of code read from memory.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2355
name = SubString("abc", 2)
try
    println(include_string(Main, "1", name))
catch e
    println(typeof(e))
end
