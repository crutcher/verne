# A field of an immutable struct marked both `const` and `@atomic` (#3307) is rc2's error for `atomic`, as
# lowering writes a field's `:atomic` before its `:const`.
struct Point
    const @atomic x::Int
end
