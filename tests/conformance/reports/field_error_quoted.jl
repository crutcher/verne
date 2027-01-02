# A `FieldError` names a type as it prints, `var"a b"`, without its parameters (#4640).
struct var"a b"{T}
    x::T
end
var"a b"(1).y
