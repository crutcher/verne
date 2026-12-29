# `string(n; base)` outside `2 ≤ abs(base) ≤ 62` is rc1's `DomainError` of the base (#2046).
println(string(3, base = 2))
println(string(3, base = 1))
