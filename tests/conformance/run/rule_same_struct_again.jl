# docs/rules/types.md (#3071): Declaring a `struct` again, unchanged, keeps the type, also one that holds itself.
# Printed by tools/typescript/src/rules.ts; change its table.
struct Node
    next::Union{Node,Nothing}
end
first_node = Node
struct Node
    next::Union{Node,Nothing}
end
println(first_node === Node)
