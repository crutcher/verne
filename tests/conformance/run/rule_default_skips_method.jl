# docs/rules/calls.md (#3071): A method for one argument doesn't step in while `f()` fills in its defaults.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x=1, y=x) = y
f(x::Int) = 2
println(f())
