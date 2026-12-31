# One program for each claim that fuzz.jl can't break by itself: a setting, a function, and a call that shows the claim false.
#
#   julia --startup-file=no attacks.jl                    compiled: the claims are used
#   julia --startup-file=no --compile=min attacks.jl      as written
#
# Output, tab-separated: SETTING, FUNCTION, NEEDS, what the program sees. NEEDS is `alone`, or the function that the
# program adds a method to. A loop that would never end is stopped by an error from its own iterator or conversion.
say(setting, f, needs, seen) = println(join((setting, f, needs, seen), '\t'))
const STEPS = Ref(0)
step(x) = (STEPS[] += 1) > 10^5 ? error("still going after $(STEPS[] - 1) steps") : x
endless(f) = (STEPS[] = 0; try Base.invokelatest(f); "ended" catch e; e isa ErrorException ? e.msg : string(typeof(e)) end)

# nothrow: two keys with one `objectid`. For 64-bit numbers it is an invertible mix of the bits, with the type's number added by
# an exclusive or, so that the partner of a key can be computed.
mix(k) = (k = ~k + (k << 21); k ⊻= k >> 24; k *= 265; k ⊻= k >> 14; k *= 21; k ⊻= k >> 28; k + (k << 31))
inverse(m) = (x = m; for _ in 1:6; x *= 2 - m * x; end; x)
unshift(y, s) = (x = y; for _ in 1:64; x = y ⊻ (x >> s); end; x)
function unmix(k)
    k = unshift(k * inverse(UInt(1) << 31 + 1), 28)
    k = unshift(k * inverse(UInt(21)), 14)
    k = unshift(k * inverse(UInt(265)), 24)
    (k + 1) * inverse(UInt(1) << 21 - 1)
end
const TWIN = unmix(objectid(1) ⊻ objectid(UInt(0)) ⊻ mix(UInt(0)))
objectid(TWIN) == objectid(1) || error("not a twin of 1")
const DICT = Base.PersistentDict{Any,String}(1 => "one")
stored(d, k) = try Base.PersistentDict(d, k, "x"); "no error" catch; "an error, caught" end
say("nothrow", "KeyValue.set", "alone", stored(DICT, TWIN))

# nothrow: a piece that starts or ends inside a character (`Base.raw_substring` is public).
const TAIL = Base.raw_substring("é", 2, 1); const HEAD = Base.raw_substring("é", 1, 1)
finds(s) = try 'a' in s; "no error" catch; "an error, caught" end
width(s) = try textwidth(s); "no error" catch; "an error, caught" end
say("nothrow", "in", "alone", try finds(TAIL) catch; "an error that passes `try`" end)
say("nothrow", "textwidth", "alone", try width(HEAD) catch; "an error that passes `try`" end)

# effect_free: the scheduler's random state is stepped, or not.
state() = Base.Partr.get_ptls_rng()
rolls() = (Base.Partr.rand_ptls(0x00000005); nothing)
let before = state(); rolls(); say("effect_free", "rand_ptls", "alone", before == state() ? "the state stays" : "the state is stepped") end

# consistent: a new number each time, or always the same one, which a change in place then changes for everybody.
ratio() = rationalize(BigInt, π)
let first = ratio(), was = string(first); Base.GMP.MPZ.set_si!(first.num, 0)
    say("consistent", "rationalize", "alone", string(ratio()) == was ? "a new number each time" : "0 after a change in place of the last answer")
end

# noub: `codeunit`'s claim doesn't leave out a call with `@inbounds`, as `:noub_if_noinbounds` would.
say("noub", "codeunit", "alone", (f(s) = @inbounds codeunit(s, 2); try repr(f("a")) catch e; string(typeof(e)) end) * " for the byte behind \"a\", with `@inbounds`")
# noub: below 2^-11 the table is read in front of its start. Base passes only numbers above 2^20.
say("noub", "paynehanek", "alone", (x -> Base.Math.paynehanek(x)[2].hi ≈ x)(0x1p-12) ? "right" : "a wrong number for 2^-12")

# terminates_locally: what `prepend!` reads grows with what it writes.
say("terminates_locally", "_prepend!", "alone", endless(() -> (v = [1, 2, 3]; prepend!(v, (step(x) for x in v)))))
# terminates_locally: an "irrational" number that is a fraction, compared with that fraction.
struct Half <: AbstractIrrational end
Base.Float64(::Half) = 0.5
Base.BigFloat(::Half; precision = 256) = precision > 10^6 ? error("still going at $precision bits") : BigFloat(1 // 2; precision)
say("terminates_locally", "<", "BigFloat", endless(() -> Half() < big(1) // 2))

# terminates_globally: the program's own integer, whose conversion takes for ever, and its own array.
struct Slow <: Integer; end
wait_() = while true; step(0); end
Base.Int(::Slow) = wait_(); Base.UInt(::Slow) = wait_(); Base.convert(::Type{UInt}, ::Slow) = wait_(); Base.rem(::Slow, ::Type{UInt}) = wait_()
struct Bytes <: AbstractVector{UInt8} end
Base.size(::Bytes) = (3,); Base.getindex(::Bytes, ::Int) = wait_()
let m = Memory{UInt8}(undef, 8), p = pointer(m)
    GC.@preserve m begin
        say("terminates_globally", "memcpy", "convert", endless(() -> Base.memcpy(p, p, Slow())))
        say("terminates_globally", "memmove", "convert", endless(() -> Base.memmove(p, p, Slow())))
        say("terminates_globally", "memset", "convert", endless(() -> Base.memset(p, 0, Slow())))
        say("terminates_globally", "memcmp", "rem", endless(() -> Base.memcmp(p, p, Slow())))
    end
end
say("terminates_globally", "_growat!", "Int", endless(() -> insert!([1, 2, 3], Slow(), 4)))
say("terminates_globally", "hash_bytes", "getindex", endless(() -> Base.hash_bytes(Bytes(), UInt64(0), Base.HASH_SECRET)))
