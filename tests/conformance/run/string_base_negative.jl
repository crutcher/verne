# A negative `n` at base 0 is rc1's `DomainError` of `n`, checked before the base's range (#2046).
println(string(-3, base = 0))
