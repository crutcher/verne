# A keyword method local to a `let` (#1851): lowered as rc1 lowers it, its function's closure type
# `var"#h#h##0"{var"#h#kw_body#1#2"}` holding the keyword body in a field, and its methods defined on the
# parametric closure type's wrapper (#1236).
println(1)
let
    h(; k = 3) = k
    println(h(), " ", h(k = 4))
    println(typeof(h))
end
