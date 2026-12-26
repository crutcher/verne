# A named tuple field supplies its field name as the keyword.
# Also needs keyword method definitions (#1851).
# Lifted by: #2044
options = (width = 4, height = 9)
measure(; height) = height
println(measure(; options.height))
