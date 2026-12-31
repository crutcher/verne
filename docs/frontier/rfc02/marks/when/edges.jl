# Hostile arguments for the other rows, each call a function of its own with constant arguments,
# so that the compiler may fold it, drop it, or drop the try. Compare with --compile=min.
nm(x) = try repr(x) catch; string(typeof(x)) end
calls = Expr[]
c(x) = push!(calls, x)
big = typemax(Int)
for t in (:(()), :((true,)), :((false,)), :((ntuple(i -> i == 40, 40))), :((ntuple(i -> i != 40, 40))))
    c(:(Base._any(identity, $t, :))); c(:(Base._all(identity, $t, :)))
end
for a in ((0, big, 2), (2, big, 0), (-1, 0), (big, 2), (3,), (big, 1, 1), (typemin(Int), 0), (2^32, 2^32)); c(:(Core._checked_mul_dims($(a...)))); end
for s in ("", "a", "a\0b", "\xff", "é"); c(:(Symbol($s))); c(:(Base.cmp(:a, Symbol($s * "x")))); end
for ch in (0x00000000, 0xffffffff, 0x80000000, 0xc3a90000, 0xf0808080, 0xc0800000, 0xf4908080); c(:(Base.unsafe_codepoint(reinterpret(Char, $ch)))); c(:(Base.Unicode.category_abbrev(reinterpret(Char, $ch)))); c(:(Base.Unicode.category_string(reinterpret(Char, $ch)))); end
for p in (:(()), :((("a",),)), :((("a", "b"), ("", ))), :((("a\0",),)), :((SubString("abc", 2, 3),),), :(((),))); c(:(Base.cmd_gen($p).exec)); end
for i in (0, 1, 2, 3, -1, big); c(:(Base.getindex(Core.svec(1, "x"), $i))); c(:(Base.codeunit("ab", $i))); c(:(repeat('é', $(i == big ? big : i)))); c(:(repeat("ab", $i))); end
for (x, y) in ((1.0, 0.0), (3.0, -1.0), (NaN, 1.0), (1.0, NaN), (Inf, 3.0), (3.0, Inf), (5e-324, 1e-320), (1e308, 5e-324), (1e300, 3e-320)); (x >= 0 && Float32(y) != 0) && (c(:(Base.rem_internal($x, $y))); c(:(Base.rem_internal($(Float32(x)), $(Float32(y)))))); c(:(Base.Math.pow_body($x, $y))); c(:(Base.two_mul($x, $y))); c(:(Base.fma($x, $y, -1.0))); end
for x in (NaN32, Inf32, -Inf32, 0f0, -0f0, floatmax(Float32), 1f-45); c(:(Base.Math._hypot($x, 1f0))); c(:(asinh($x))); c(:(asinh($(Float64(x))))); c(:(Base.Math._hypot($(Float16(x)), Float16(1)))); end
for (a, b) in (((:a, :a), (:a,)), ((), ()), ((:a, :b), (:c, :c)), ((:a,), (:b, :a))); c(:(Base.merge_names($a, $b))); c(:(Base.diff_names($a, $b))); c(:(Base.sym_in(:a, $a))); end
module Outer; module Inner; end; end
for m in (:(Outer.Inner), :Main, :Base, :Core, :(Base.Math), :(Module(:X))); c(:(Base.moduleroot($m))); c(:(Base.fullname($m))); end
for (m, s) in ((0x00000000, 7), (0x00000001, 7), (0xffffffff, typemax(UInt64) % Int)); c(:(Base.Partr.rand_uniform_max_int32($m, $s % UInt64))); end
for (a, b) in (("", ""), ("a", "b"), ("ab", "a"), ("a\0b", "a\0c"), ("\xff", "a")); c(:(Base._memcmp($a, $b))); end
for a in (:(), :("a"), :(:s), :('é')), b in (:("\0"), :(:t), :('\xff')); a === :() ? c(:(string($b, "x"))) : c(:(string($a, $b, 'z'))); end
k = 0
for x in calls
    global k += 1
    f, g, h = Symbol(:f, k), Symbol(:g, k), Symbol(:h, k)
    @eval $f() = $x
    @eval $g() = try $x; "returned" catch e; string(typeof(e)) end
    @eval $h() = try $x catch e; e end
    v = try repr(Base.invokelatest(eval(f))) catch e; "THROWS " * first(sprint(showerror, e), 120) end
    flush(stdout); println(x, " => ", v, " | ", Base.invokelatest(eval(g)), " | ", try nm(Base.invokelatest(eval(h))) catch e; "ESCAPES " * string(typeof(e)) end)
end
const mr = Base.moduleroot
println("moduleroot public: ", Base.ispublic(Base, :moduleroot))
