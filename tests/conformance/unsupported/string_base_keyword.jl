# A keyword call of a builtin whose Base function takes keywords (#2559): Julia's
# `string(n; base, pad)` gives the digits, and what such a call gives depends on the keywords' names,
# which `Core.kwcall` doesn't get yet.
# Lifted by: #2046
println(1)
println(string(3, base = 2))
