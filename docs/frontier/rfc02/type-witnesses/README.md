# Who is wrong about `A <: B`? Ask for a value

**Two of our 30 examples of a wrong answer by Julia are no mistake of Julia's, and in four others our own definition now gives the same wrong answer.**

[flood-pairs.tsv](../definition/tools/flood-pairs.tsv) has the smallest pairs of types on which [our definition](../definition) and Julia 1.14.0-rc1 differed. 30 of them, in groups R1 and R2, are listed there as mistakes of rc1. A difference alone doesn't say who is wrong. This folder has a reason for each of the 30, in [witnesses.tsv](witnesses.tsv), and [cases.jl](cases.jl) checks them in rc1:

| Rows | rc1 says | What shows it |
|---|---|---|
| 10 | `A <: B` | **a value** that is in `A` and not in `B`, by rc1's own `isa`. So these are wrong |
| 18 | not `A <: B` | **a type between them:** rc1 says yes to `A <: M` and to `M <: B`. So one of three answers is wrong. Which one, the three don't say |
| **2** (290 and 297) | not `A <: B` | **rc1 is right,** and our label was wrong |

## Rows 290 and 297

Is the type `P = Tuple{B,B} where {A,B<:A}` a `Type{Tuple{U,U}}` for some `U`? rc1 says no. `P` has `(1,1)` and `(true,true)`, but not `(1,true)`. A tuple type that asks one thing of the first place and another of the second has the third with the first two ([Product.antt](src/Product.antt), proved for any two such conditions). So `P` isn't one. Row 297 is the same with `A<:Real`. Our definition said yes when the table was made, and says no today.

## What our definition says today

With `--today` the script asks it about the 30 rows again. In 24 it still differs from rc1, as it should. It agrees in rows 290 and 297, rightly now, and in **273, 275, 277 and 278, where rc1's yes is wrong.** All four have a tail like this one:

```julia
Tuple{Vararg{Union{Nothing,Real}}} <: (Tuple{Vararg{Union{A,B}}} where {A,B})     # true, and false would be right
(1,true,nothing) isa (Tuple{Vararg{Union{A,B}}} where {A,B})                      # false
```

The definition contradicts itself there, too: asked about `Tuple{Int64,Bool,Nothing}`, it says no. It's F113 of the [register](../register/findings.md), and open. When the table was made it said no to all four.

**What doesn't change:** the counts of differences in C62. They count where the two differ, whoever is right.

## Two more ways to be wrong

These are about Julia only. The first was run on rc2, the second on rc1; our definition wasn't asked.

- **A union under a variable** ([bounds.jl](bounds.jl), on rc2). A question can need one side of a union in one place and the other side in another. `<:` says no, though it says yes once the right choice is written in. In the same file: `Tuple{T,T} where {S<:Int,T>:S}` has the value `(1,"a")`, and still `<:` says that it's below `Tuple{T,T} where T`.
- **Printing a union** intersects it with the names that Julia knows for types. For 35 unions of a vector and a matrix type, one side of the union answers, each time with the right parameter. [Intersect.antt](../definition/src/Intersect.antt) does a part of this only.

## Run it

Set `RATTLE`, `ANTT`, `JULIA` (1.14.0-rc1) and `JULIA_RC2` (1.14.0-rc2). It takes about a minute, and two with `--today`.

```sh
bun docs/frontier/rfc02/type-witnesses/check.ts --today
```
