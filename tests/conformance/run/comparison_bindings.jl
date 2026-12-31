# The name at each link belongs to this program, including a function with a Base name (#2265).
<(a, b) = false
println(1 < 2 < 3)
⊏(a, b) = a <= b
println(1 ⊏ 2 ⊏ 3)
println(1 ⊏ 2 < 3)
println(1 === 1 ⊏ 3)
