pick(x::Int64) = x + 1
pick(x) = 99
via(b) = pick(b ? 41 : true)
t001() = via(false)
t002() = via(true)
t003() = abs(-42)
