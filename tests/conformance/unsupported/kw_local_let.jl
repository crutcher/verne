# A keyword method local to a `let` (#1851): lowered as rc1 lowers it (its function's closure type
# `var"#h#h##0"{var"#h#kw_body#1#2"}` holds the keyword body in a field), but eval can't yet define a method
# on a parametric struct's wrapper, so it is refused where the first method is defined (R1516). rc1 prints
# `1`, `3 4`, then `var"#h#h##0"{var"#h#kw_body#1#2"}`.
# Lifted by: #1236, #1851
println(1)
let
    h(; k = 3) = k
    println(h(), " ", h(k = 4))
    println(typeof(h))
end
