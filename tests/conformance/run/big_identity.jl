# `===` of `BigInt`s (#1450): Verne compares two by their integers (the maintainer's decision on #1450,
# option (B)). rc1 compares their addresses, so it agrees here, where both sides are one object, but
# `big(2) === big(2)` is `false` in rc1 and `true` in Verne: a known difference, left out of this program.
x = 170141183460469231731687303715884105728
println(x == x)
println(x === x)
y = (x, 1)
println(y === y)
struct Holder
    v::BigInt
end
h = Holder(x)
println(h == h)
println(h === h)
