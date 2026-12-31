# docs/rules/control.md (#3071): An `if` that takes no branch gives `nothing`, but a failed `&&` gives `false`.
# Printed by tools/typescript/src/rules.ts; change its table.
println(if false
    1
end)
println(false && 1)
