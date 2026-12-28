# `swapfield!` and `replacefield!` (#3307), rc2's builtins, with `swapproperty!` and `replaceproperty!` and the
# macros `@atomicswap` and `@atomicreplace` that lower to them. A field's kind and the orders decide the
# `ConcurrencyViolationError`s as for `setfield!`; a failed replace writes nothing; the result's NamedTuple
# names the field's type, `@NamedTuple{old, success::Bool}` for an untyped one. Errors that a catch can't see
# yet in Verne (an undefined field, a wrong type) are in reports/.
mutable struct M
    @atomic a::Int
    const @atomic d::Int
    e::Int
    b
    @atomic c
    f
    M() = new(0, 0, 0)
end
struct I; x::Int; end
function t(name, f)
    try
        r = f()
        println(name, " => ", repr(r), " :: ", typeof(r))
    catch e
        println(name, " !! ", e)
    end
end
m = M()
t("swap a", () -> swapfield!(m, :a, 5, :sequentially_consistent))
t("swap a again", () -> swapfield!(m, :a, 6, :monotonic))
t("swap a notatomic", () -> swapfield!(m, :a, 6))
t("swap a unordered", () -> swapfield!(m, :a, 6, :unordered))
t("swap a acquire", () -> swapfield!(m, :a, 6, :acquire))
t("swap a release", () -> swapfield!(m, :a, 6, :release))
t("swap b seq", () -> swapfield!(m, :b, 2, :sequentially_consistent))
t("swap d", () -> swapfield!(m, :d, 2, :sequentially_consistent))
t("swap e", () -> swapfield!(m, :e, 2))
t("swap pos", () -> swapfield!(m, 3, 4))
t("swap bad order", () -> swapfield!(m, :a, 2, :bogus))
t("swap arity", () -> swapfield!(m, :a))
t("replace a ok", () -> replacefield!(m, :a, 6, 7, :sequentially_consistent))
t("replace a fail", () -> replacefield!(m, :a, 6, 8, :sequentially_consistent))
t("replace a fail2", () -> replacefield!(m, :a, 6, 8, :sequentially_consistent, :acquire))
t("replace a order >", () -> replacefield!(m, :a, 6, 8, :monotonic, :acquire))
t("replace a fail notatomic", () -> replacefield!(m, :a, 6, 8, :sequentially_consistent, :not_atomic))
t("replace a fail release", () -> replacefield!(m, :a, 6, 8, :sequentially_consistent, :release))
t("replace a notatomic", () -> replacefield!(m, :a, 7, 8))
t("replace f after", () -> isdefined(m, :f))
t("replace b atomic", () -> replacefield!(m, :b, 3, 4, :sequentially_consistent))
t("replace b mixed", () -> replacefield!(m, :b, 3, 4, :not_atomic, :sequentially_consistent))
t("replace a bad expected type", () -> replacefield!(m, :a, "x", 9, :sequentially_consistent))
t("replace d", () -> replacefield!(m, :d, 0, 9, :sequentially_consistent))
t("replaceproperty conv", () -> replaceproperty!(m, :a, 7, 0x09, :sequentially_consistent))
t("swapproperty conv", () -> swapproperty!(m, :a, 0x0a, :sequentially_consistent))
t("@atomicswap", () -> @atomicswap m.a = 11)
t("@atomicswap ord", () -> @atomicswap :acquire_release m.a = 12)
t("@atomicswap b", () -> @atomicswap m.b = 12)
t("@atomicreplace", () -> @atomicreplace m.a 12 => 13)
t("@atomicreplace fail", () -> @atomicreplace m.a 12 => 13)
t("@atomicreplace ord", () -> @atomicreplace :acquire_release :acquire m.a 13 => 14)
t("@atomicreplace .success", () -> (@atomicreplace m.a 15 => 16).success)
n = M()
n.b = 1
@atomic n.c = 2
n.f = :f
t("swap b", () -> swapfield!(n, :b, "two"))
t("swap c", () -> swapfield!(n, :c, 3.5, :acquire_release))
t("replace b", () -> replacefield!(n, :b, "two", 3))
t("replace b fail", () -> replacefield!(n, :b, "two", 4))
t("replace c", () -> replacefield!(n, :c, 3.5, 4, :sequentially_consistent))
t("replace c fail", () -> replacefield!(n, :c, 3.5, 5, :sequentially_consistent, :monotonic))
t("replace f by position", () -> replacefield!(n, 6, :f, :g))
t("swap c by position", () -> swapfield!(n, 5, nothing, :monotonic))
t("swapproperty default", () -> swapproperty!(n, :b, 5))
t("replaceproperty default", () -> replaceproperty!(n, :b, 5, 6))
t("@atomicswap c", () -> @atomicswap n.c = 7)
t("@atomicreplace c", () -> @atomicreplace :monotonic n.c 7 => 8)
t("@atomicreplace c old", () -> (@atomicreplace n.c 8 => 9).old)
t("show", () -> (getfield(n, :a, :acquire), n.b, getfield(n, :c, :acquire), n.f))
