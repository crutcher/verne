# docs/rules/control.md (#3071): A `global` function in a loop that never runs isn't defined.
# Printed by tools/typescript/src/rules.ts; change its table.
while false
    global f() = 1
end
println(isdefined(Main, :f))
