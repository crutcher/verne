# A closure that writes a captured local, whose name is like a keyword body's (#3712): its value must not be
# copied into the closure. rc2 prints 2.
# Lifted by: #1658
let var"#kw_body#" = 1
    (() -> (var"#kw_body#" = 2))()
    println(var"#kw_body#")
end
