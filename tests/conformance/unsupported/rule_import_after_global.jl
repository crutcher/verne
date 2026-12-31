# docs/rules/assignment.md (#3071): An explicit import can take the place of a bare `global` declaration.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2354
module A
    x = 1
end
global b
import .A: x as b
println(isdefined(Main, :b))
