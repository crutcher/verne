# Small programs, proved right for every input

A test tries some inputs. Here are small Julia programs with a *proof*: a text that a program, the proof checker, has checked line
by line, and that says what the program returns for **every** input of a kind, without running it on each.

This page is for someone who knows Julia and has never seen a proof. Each program has its text, one sentence that is guaranteed, and
what the sentence does not cover. The idea is from crutcher/verne#4423.

## Start here: a program that looks right and isn't

```julia
function isprime32(n)
    n < Int32(2) && return false
    d = Int32(2)
    while d * d <= n
        n % d == 0 && return false
        d += Int32(1)
    end
    return true
end
```

This tries every divisor up to the square root, as one learns it. With `Int32` numbers it is wrong:

> **Proved:** `isprime32(Int32(2147483647))` returns `false`, and 2147483647 is a prime.

Why: 2147483647 is `typemax(Int32)`, so no `Int32` is above it. `d * d` should pass `n` at `d = 46341`, but there the product no longer
fits and becomes a negative number. So `d * d <= n` stays true, and the loop goes on until `d` is `n` itself. That divides `n`, so the
answer is `false`. Julia 1.14.0-rc2 gives the same answer, after about two seconds.

The proof does not step through those two thousand million rounds. It says what holds before every round, and that it still holds
after one.

## The same program with an ordinary counter

```julia
function isprime(n)
    n < 2 && return false
    d = 2
    while d * d <= n
        n % d == 0 && return false
        d += 1
    end
    return true
end
```

> **Proved:** right for every `Int64`. `isprime(n)` is `true` if `n` is at least 2 and no number from 2 to `n - 1` divides it, and
> `false` for every other `Int64`. Up to 9223372030926249001 a run stays within Verne's own limit of steps. Above that, the guarantee
> is for a run that may take more steps than Verne allows.

We expected the proof to fail for large `n`, because `d * d` stops fitting from `d = 3037000500` on. It did not fail: the loop
says `true` only when a product is above `n`, and a product that no longer fits is smaller than the real one. So the real one is above
`n` too. And the loop always ends: below 9223372036854775801 some product is above `n`, and each of the last seven numbers has a small
divisor.

`isprime(97)` is `true`; `isprime(91)`, `isprime(1)` and `isprime(-7)` are `false`.

What goes wrong instead is time. Up to 3037000499² = 9223372030926249001 there are at most 3037000498 rounds, which take
seconds. Above that, a prime can take years: for the largest prime that fits, 9223372036854775783, the loop first stops at
`d = 356838879318862893`. (That number is computed, not proved. The proof has a bound that is about eight
times as large.) So many rounds are more than Verne's limit, and it would stop without an answer.

## The repair is one line

```julia
    while d <= n ÷ d
```

> **Proved:** right for every `Int64`, and 182220030061 steps are always enough. That is far below Verne's limit, so nothing is left out.

For `d` from 2 on the quotient `n ÷ d` always fits, so nothing can go wrong. Julia 1.14.0-rc2 answers for 9223372036854775783 in 11 seconds.

## The remainder of a power: right up to one number, and above it not always

```julia
function modpow(b, e, m)
    r = 1 % m
    b = b % m
    while e > 0
        if e % 2 == 1
            r = r * b % m
        end
        b = b * b % m
        e = e ÷ 2
    end
    return r
end
```

> **Proved:** for `Int64`s `b >= 0`, `e >= 0` and `m` from 1 to 3037000500, `modpow(b, e, m)` is the remainder of `b^e` by `m`.
> 3961 steps are always enough.
>
> **Proved:** with the next `m` it can be wrong: `modpow(3037000500, 2, 3037000501)` is -2746052118, and the remainder is 1.

Both factors of `b * b` are below `m`, so the product fits as long as `(m - 1)^2` does. Base's `powermod` gives 1 here.
`modpow(3, 200, 13)` is 9. Nothing is proved for any other `m`, or for a negative `b` or `e`. Above 3037000500 some calls are right, as
`modpow(2, 10, 3037000501)`, which is 1024. In Julia, `modpow(2, 3, 0)` throws a `DivideError`, `modpow(2, 3, -5)` is 3 where `powermod`
gives -2, and `modpow(-3, 1, 13)` is -3 where `powermod` gives 10.

## The check digit of card numbers

```julia
function luhn(n)
    s = 0
    double = false
    while n > 0
        d = n % 10
        if double
            d = 2d
            if d > 9
                d -= 9
            end
        end
        s += d
        double = !double
        n = n ÷ 10
    end
    return s % 10 == 0
end
```

From the right, every second digit counts double, less 9 if that has two figures; the sum must end in 0.

> **Proved:** for every `Int64` above 0, it returns whether the number's digits pass this check. 1261 steps are always enough.
>
> **Proved:** if a number from 0 on passes, every `Int64` from 0 on that differs from it in one digit is refused.
>
> **Proved:** it returns `true` for 0 and for every negative number.

So one mistyped digit in such a number is always noticed: `luhn(79927398713)` is `true`, and `luhn(79927398710)` is `false`. The
last sentence is a mistake that no list of card numbers shows: `luhn(-5)` and `luhn(-6)` are both `true`. Ask for `n > 0` first.

## A number read backwards

```julia
function reversenumber(n)
    r = 0
    while n > 0
        r = 10r + n % 10
        n ÷= 10
    end
    return r
end
```

> **Proved:** for every `Int64` from 0 on, it returns the number with its digits in the other order, if that is an `Int64`. 1261 steps
> are always enough.
>
> **Proved:** `reversenumber(1000000000000000099)` is -8546744073709551615.

The second one is wrong: the digits in the other order make 9900000000000000001, which is no `Int64`. `reversenumber(1234)` is 4321,
and `reversenumber(120)` is 21, since 021 is 21. For negative numbers nothing is proved; in Julia, `reversenumber(-12)` is 0.

## The integer square root

```julia
function introot(n)
    n < 0 && throw(DomainError(n, "negative"))
    lo, hi = 0, 3037000500
    while hi - lo > 1
        mid = (lo + hi) ÷ 2
        if mid * mid <= n
            lo = mid
        else
            hi = mid
        end
    end
    return lo
end
```

> **Proved:** for every `Int64` from 0 on, it returns the number `r` with `r^2 <= n < (r + 1)^2`. 2061 steps are always enough.

`introot(99)` is 9 and `introot(100)` is 10. For negative numbers it throws an error, and nothing is proved.

The short way, `floor(Int, sqrt(n))`, is not always right, as Julia shows: for `n = 9223372030926249000` it gives 3037000499, whose square is
`n + 1`. `introot` and Base's `isqrt` give 3037000498.

## The least common multiple, and a function that calls another

```julia
function mygcd(a, b)
    while b != 0
        a, b = b, a % b
    end
    return a
end

function mylcm(a, b)
    return a * b ÷ mygcd(a, b)
end
```

> **Proved:** for `a` and `b` from 0 on and not both 0, `mylcm(a, b)` is the least common multiple, if `a * b` is an `Int64`.
> 2576 steps are always enough.
>
> **Proved:** `mylcm(6000000000, 4000000000)` is 2776627963.

The second one is wrong: the answer is 12000000000, which is a small `Int64`. But `a * b` isn't one, and wraps before the division. The
repair is to divide first, `a ÷ mygcd(a, b) * b`, as Base's `lcm` does.

> **Proved:** with this line, for `a` and `b` from 0 on and not both 0, it is the least common multiple whenever that is an `Int64`.
> 2576 steps are always enough.

Both give 12 for 4 and 6. For two zeros nothing is proved; in Julia, `mylcm(0, 0)` throws a `DivideError`. Nothing is proved for negative
numbers either, and there `mygcd` differs from Base: `mygcd(4, -6)` is -2, and `gcd(4, -6)` is 2.

```julia
function totient(n)
    c = 0
    k = 1
    while k <= n
        if mygcd(n, k) == 1
            c += 1
        end
        k += 1
    end
    return c
end
```

> **Proved:** for every `Int64` from 0 on, except the largest, it returns how many of the numbers from 1 to `n` have no divisor but 1 in
> common with `n`. `40n + 2611` steps are always enough. Up to `n = 115292150460684632` that is within Verne's own limit of steps; above
> that, the guarantee is for a run that may take more.

`totient(12)` is 4 and `totient(97)` is 96. The largest `Int64` is left out because `k <= n` is then true for every `k`.

## Adding fractions

A fraction is a pair here, its numerator and its denominator.

```julia
function reduced(n, d)
    g = mygcd(n, d)
    return n ÷ g, d ÷ g
end

function addfrac(a, b, c, d)
    return reduced(a * d + b * c, b * d)
end

function mulfrac(a, b, c, d)
    return reduced(a * c, b * d)
end
```

> **Proved:** for `a`, `b`, `c` and `d` from 0 on, with `b` and `d` not 0, `addfrac(a, b, c, d)` is `a/b + c/d` in lowest terms, if
> `a * d + b * c` and `b * d` are `Int64`s. 2622 steps are always enough.
>
> **Proved:** in the same way `mulfrac(a, b, c, d)` is `a/b * c/d` in lowest terms, if `a * c` and `b * d` are `Int64`s.
>
> **Proved:** `addfrac(1, 4294967296, 1, 4294967296)` is `(1, 0)`.

"In lowest terms" says three things: the pair is the same fraction, no number but 1 divides both parts, and the denominator is above 0.
So `addfrac(1, 6, 1, 3)` is `(1, 2)`.

The third sentence is a wrong answer without any error: 1/4294967296 twice is 1/2147483648, which Base's `1//4294967296 + 1//4294967296`
gives. But `b * d` is 2^64 here, which wraps to 0, and `reduced` makes `(1, 0)` of it. It's the same for a product:
`mulfrac(3, 4294967296, 1, 4294967296)` is proved to be `(1, 0)` too, and there Base's `*` throws an `OverflowError`. Nothing is
proved for other products that don't fit, for a denominator of 0, or for negative numbers: in Julia, `addfrac(1, 2, -1, 3)` is `(1, 6)`,
but `addfrac(1, 2, -5, 6)` is `(1, -3)`, with the sign below.

These proofs are put together from parts. The theorem about the body of `mygcd` doesn't name a file. Another program with the same
function can use it, for `Int64`s from 0 on, once it is shown that the call reaches this body and that `!=` and `%` are the usual
ones there. So far that is shown for the file above. `reduced` takes the theorem as one step, and `addfrac` and `mulfrac` take the
one about `reduced` as one step.

## Binary search, and its repair

```julia
function search(v, x)
    lo = 1
    hi = length(v)
    while lo <= hi
        mid = (lo + hi) ÷ 2
        y = v[mid]
        y == x && return mid
        if y < x
            lo = mid + 1
        else
            hi = mid - 1
        end
    end
    return 0
end
```

`search2` is the same function, but with `mid = lo + (hi - lo) ÷ 2`. That is the well-known repair: `lo + hi` can be too large for an
`Int64`, and for `1 <= lo <= hi`, as it is here, `lo + (hi - lo) ÷ 2` can't.

> **Proved:** if the range `a:z` has fewer than 2^62 elements, `search(a:z, x)` is the position of `x` in it, or 0 if `x` isn't there,
> for `x`, `a` and `z` from 0 on. 2529 steps are always enough.
>
> **Proved:** `search(1:4611686018427387904, 4611686018427387904)`, with 2^62 elements, throws a `BoundsError` for the index
> -4611686018427387904.
>
> **Proved:** `search2(a:z, x)` is right in the same sense if `a:z` has at most 2^63 - 2 elements. 2761 steps are always enough.
>
> **Proved:** `search2(0:9223372036854775806, 9223372036854775807)`, with 2^63 - 1 elements, throws a `BoundsError` for the index
> -9223372036854775808.

So both limits are exact: one element more, and there is a search that fails. The repair leaves the other sum, `mid + 1`. If `x` is above
everything in a range with 2^63 - 1 elements, the last `mid` is 2^63 - 1, `mid + 1` wraps to -2^63, and the loop goes on from there.
The answer should have been 0. Other searches in ranges of that length can be right: in Julia,
`search2(0:9223372036854775806, 9223372036854775806)` is 9223372036854775807, the position of the last element.

These are ranges because a range takes no memory, whatever its length. An empty range counts too, such as `5:4`. Nothing is proved about
ranges with a negative end, such as `-4:4` or `0:-1`, or about a `Vector`.

## Functions that call themselves

```julia
function fact(n)
    if n <= 1
        return 1
    end
    return n * fact(n - 1)
end

function fib(n)
    if n < 2
        return n
    end
    return fib(n - 1) + fib(n - 2)
end
```

> **Proved:** for `n` from 0 to 20, `fact(n)` is `n!`. From 21 on, `n!` is no `Int64` any more, and `fact(n)` is another number: `n!`
> wrapped. This holds as long as `n + 1` calls may be open at once, which on Verne's command line is for `n` up to 199999.
>
> **Proved:** for `n` from 0 to 92, `fib(n)` is the Fibonacci number `n`, where number 0 is 0 and number 1 is 1. From 93 on that is no
> `Int64` any more, and `fib(n)` is the number wrapped, again for `n` up to 199999.

"Wrapped" means the `Int64` that differs from the right number by a multiple of 2^64. So `fact(21)` is -4249290049419214848, and
`fact(66)` is 0. Nothing is proved for a negative `n`, nor for one from 200000 on. Verne's command line allows 200000 open
calls, so `fact(200001)` ends with a `StackOverflowError` there.

The proof covers a call that nobody will see the end of: `fib(92)` makes 24400320830243753475 calls, which would take more than 700
years at a billion a second. The checker takes one second for the whole file, since it never runs `fib`. It checks that each call is
right if the two calls inside it are. `18n + 20` steps are always enough for `fact`, and `22n + 24` for `fib`. Here a step is counted along
one chain of calls, as Verne's own limit counts it, and not over all of them.

## Formulas that one writes without a thought

```julia
function oddnumber(n)
    return n % 2 == 1
end
```

> **Proved:** for every `Int64` from 0 on, `oddnumber(n)` is `true` if `n` is odd and `false` if it is even. For every negative
> number it is `false`, also for an odd one.

In Julia `-3 % 2` is `-1`, not `1`. Base's `isodd(-3)` is `true`.

```julia
function average(a, b)
    return (a + b) ÷ 2
end

function average2(a, b)
    return a + (b - a) ÷ 2
end
```

> **Proved:** for `a` and `b` from 0 on, `average(a, b)` is half of `a + b`, rounded down, if `a + b` is an `Int64`. If it isn't, the
> answer is a negative number, always.
>
> **Proved:** for all `a` and `b` from 0 on, `average2(a, b)` is half of `a + b`. If that isn't a whole number, it is rounded down if
> `a < b`, and up if `a > b`.

So `average(9223372036854775807, 1)` is -4611686018427387904. The usual repair, `average2`, has no such case for numbers from 0
on, but it depends on the order: `average2(4, 9)` is 6, and `average2(9, 4)` is 7. Nothing is proved of either for negative numbers, and
there `average2` has such cases too: `average2(typemin(Int), typemax(Int))` is -9223372036854775808, and half the sum is -0.5.

```julia
function sumto(n)
    return n * (n + 1) ÷ 2
end

function sumto2(n)
    if n % 2 == 0
        return n ÷ 2 * (n + 1)
    end
    return n * ((n + 1) ÷ 2)
end
```

> **Proved:** for `n` from 0 to 3037000499, `sumto(n)` is `1 + 2 + … + n`. For every larger `n` it isn't.
>
> **Proved:** `sumto2(n)` is `1 + 2 + … + n` whenever that is an `Int64`, which is for `n` from 0 to 4294967295.

`sumto` is wrong long before its answer would be too large: the sum up to 3037000500 is 4611686020018625250, about half of the
largest `Int64`, and `sumto(3037000500)` is -4611686016836150558. `sumto2` halves first, whichever of `n` and `n + 1` is even.

12 steps are always enough for `oddnumber` and `average`, 14 for `average2` and `sumto`, and 24 for `sumto2`.

## Two programs without a loop

```julia
function myclamp(x, lo, hi)
    if x < lo
        return lo
    elseif x > hi
        return hi
    else
        return x
    end
end
```

> **Proved:** for every three `Int64`s it returns `lo` if `x < lo`, else `hi` if `x > hi`, else `x`.

With `lo <= hi` the result lies between the two. With the bounds the wrong way round it differs from Base's `clamp`:
`myclamp(2, 3, 1)` is 3, and `clamp(2, 3, 1)` is 1.

`sort3(a, b, c)` puts three numbers in order with three comparisons.

> **Proved:** for every three `Int64`s it returns the same three numbers, the smallest first.

`sort3(3, 1, 2)` is `(1, 2, 3)`.

## What "proved" means here

- The proof is about the program's **text**. The checker reads the text, turns it into Julia's lowered code and follows that code
  as Verne runs it. Verne is a Julia whose own behaviour is written down precisely and proved.
- Each proof about a result also says that the call prints nothing and leaves the global variables and
  every array and object as they were.
- It is a statement about Verne. That Julia does the same is something we *tested*, on the examples on this page.
- The guarantee includes that the call ends, if it is given enough steps. How many are enough is part of the statement. A function
  that is called may take as many steps as its caller has left, and they aren't taken from the caller. So these numbers, and the limit
  of Verne's command line, 2^62, are for each call by itself. Only `isprime` with `d * d <= n` and `totient` can need more than that.

## What is not covered

- Any other definition in the same file or session. The proof is about the program's text run alone, in a fresh Verne. For
  `fact` and `fib` that is one text with both, and for the formulas one with these five. For `mygcd`, `mylcm` and `totient` it
  is one text with the four functions: these three and `mylcm2`, the repaired `mylcm`. For `addfrac` and `mulfrac` it is one with
  `mygcd`, `reduced` and these two.
- Other types of argument: `Float64`, `BigInt`, or, except for the one call above, `Int32`.
- How long a call takes in seconds. The proofs count steps.

## Where the proofs are

| Program | File in [`prelude_laws`](../../crates/verne/prelude_laws/README.md) | Lines | What it uses of Base |
|---|---|---|---|
| `isprime32` | [`Prime32`](../../crates/verne/prelude_laws/lemmas/Prime32.antt) | 224 | `<`, `*`, `<=`, `%`, `==`, `+`, `Int32` |
| `isprime` | [`Prime`](../../crates/verne/prelude_laws/lemmas/Prime.antt) | 256 | `<`, `*`, `<=`, `%`, `==`, `+` |
| `isprime` with `÷` | [`PrimeQuotient`](../../crates/verne/prelude_laws/lemmas/PrimeQuotient.antt) | 257 | `<`, `÷`, `<=`, `%`, `==`, `+` |
| `modpow` | [`Power`](../../crates/verne/prelude_laws/lemmas/Power.antt) | 270 | `%`, `>`, `==`, `*`, `÷` |
| `luhn` | [`Luhn`](../../crates/verne/prelude_laws/lemmas/Luhn.antt) | 333 | `>`, `%`, `*`, `-`, `+`, `!`, `÷`, `==` |
| `reversenumber` | [`Reverse`](../../crates/verne/prelude_laws/lemmas/Reverse.antt) | 228 | `>`, `*`, `%`, `+`, `÷` |
| `introot` | [`Root`](../../crates/verne/prelude_laws/lemmas/Root.antt) | 263 | `<`, `-`, `>`, `+`, `÷`, `*`, `<=` |
| `mygcd`, `mylcm`, `totient` | [`Gcds`](../../crates/verne/prelude_laws/lemmas/Gcds.antt) | 541 | `!=`, `==`, `!`, `%`, `*`, `÷`, `<=`, `+` |
| `search` | [`Search`](../../crates/verne/prelude_laws/lemmas/Search.antt) | 348 | `length`, `v[i]`, `<=`, `<`, `==`, `+`, `-`, `÷` |
| `search2` | [`Searches`](../../crates/verne/prelude_laws/lemmas/Searches.antt) | 321 | `length`, `v[i]`, `<=`, `<`, `==`, `+`, `-`, `÷` |
| `addfrac`, `mulfrac` | [`Fractions`](../../crates/verne/prelude_laws/lemmas/Fractions.antt) | 375 | `!=`, `==`, `!`, `%`, `÷`, `*`, `+` |
| `fact`, `fib` | [`Recursive`](../../crates/verne/prelude_laws/lemmas/Recursive.antt) | 311 | `<=`, `<`, `*`, `+`, `-` |
| `oddnumber`, `average`, `average2`, `sumto`, `sumto2` | [`Formulas`](../../crates/verne/prelude_laws/lemmas/Formulas.antt) | 367 | `%`, `==`, `÷`, `*`, `+`, `-` |
| `myclamp` | [`Clamp`](../../crates/verne/prelude_laws/lemmas/Clamp.antt) | 121 | `<`, `>` |
| `sort3` | [`Sort3`](../../crates/verne/prelude_laws/lemmas/Sort3.antt) | 141 | `>` |

`>` and `!=` are run from Base's own source, where they are `y < x` and `!(x == y)`. The other operators on whole numbers, `!`,
and a range's `length` and `v[i]` are Verne's own built-in ones. The three prime programs share 203 lines about divisors
([`Trial`](../../crates/verne/prelude_laws/lemmas/Trial.antt)), and `luhn` and `reversenumber` share 196 about digits ([`Digits`](../../crates/verne/prelude_laws/lemmas/Digits.antt)). The theorem about the
body of `mygcd` is in [`Euclid`](../../crates/verne/prelude_laws/lemmas/Euclid.antt), 201 lines. Each file is checked in one to five
seconds, once the files that it builds on have been.
