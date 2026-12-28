# A keyword method local to a function (#1851): its body's closure `#g#kw_body#1#outer##0`, held by the
# function's `#g#outer##1`, whose methods eval can't define yet (R1516). rc1 prints `7`.
# Lifted by: #1236, #1851
function outer()
    g(x; k = 1) = x + k
    g(1; k = 2) + g(3)
end
println(outer())
