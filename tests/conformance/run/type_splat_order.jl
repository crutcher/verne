# All operands are evaluated before iteration starts (#2787).
println(Tuple{nothing..., 1 ÷ 0})
