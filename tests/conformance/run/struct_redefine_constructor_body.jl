# A struct written again with the same fields is the same type, and its inner constructor is replaced
# (`src/datatype.c:3153`).
struct DefaultValue
    value::Int
    DefaultValue() = new(3)
end
old_type = DefaultValue
old_value = DefaultValue()

struct DefaultValue
    value::Int
    DefaultValue() = new(8)
end
println(old_type === DefaultValue)
println(old_value.value, " ", DefaultValue().value)
