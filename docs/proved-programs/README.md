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
- Each proof also says that the call prints nothing and leaves the global variables and every array and object as they were.
- It is a statement about Verne. That Julia does the same is something we *tested*, on the examples on this page.
- The guarantee includes that the call ends, if it is given enough steps. How many are enough is part of the statement. A function
  that is called may take as many steps as its caller has left, and they aren't taken from the caller. So these numbers, and the limit
  of Verne's command line, 2^62, are for each call by itself. Only `isprime` with `d * d <= n` can need more than that.

## What is not covered

- Any other definition in the same file or session. The proof is about the program's text run alone, in a fresh Verne.
- Other types of argument: `Float64`, `BigInt`, or, except for the one call above, `Int32`.
- How long a call takes in seconds. The proofs count steps.

## Where the proofs are

| Program | File in [`prelude_laws`](../../crates/verne/prelude_laws/README.md) | Lines | What it uses of Base |
|---|---|---|---|
| `isprime32` | [`Prime32`](../../crates/verne/prelude_laws/lemmas/Prime32.antt) | 224 | `<`, `*`, `<=`, `%`, `==`, `+`, `Int32` |
| `isprime` | [`Prime`](../../crates/verne/prelude_laws/lemmas/Prime.antt) | 256 | `<`, `*`, `<=`, `%`, `==`, `+` |
| `isprime` with `÷` | [`PrimeQuotient`](../../crates/verne/prelude_laws/lemmas/PrimeQuotient.antt) | 257 | `<`, `÷`, `<=`, `%`, `==`, `+` |
| `myclamp` | [`Clamp`](../../crates/verne/prelude_laws/lemmas/Clamp.antt) | 121 | `<`, `>` |
| `sort3` | [`Sort3`](../../crates/verne/prelude_laws/lemmas/Sort3.antt) | 141 | `>` |

`>` is run from Base's own source, where it is `y < x`. The other operators on whole numbers are Verne's own built-in ones. The three
prime programs share 203 lines about divisors ([`Trial`](../../crates/verne/prelude_laws/lemmas/Trial.antt)). Each file is checked in
one to four seconds, once the files that it builds on have been.
