# A struct redefined with other `const` fields (#3211) is a new type in rc1; Verne, which tells a
# redefinition by the fields' names and types, refuses it.
# Lifted by: #3211
mutable struct B
    x::Int
end
b = B(1)
mutable struct B
    const x::Int
end
println(typeof(b) === B)
