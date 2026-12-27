# A named tuple literal whose field is named by a property is rc1's syntax error (#2044).
println(1)
x = (b = 1,)
(x.b = 1,)
