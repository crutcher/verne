# Int64 fast paths against Julia 1.14.0-rc1

Verne's `main` computes some `Int64` operations with hand-written code. For 13 functions this folder proves that it agrees with Julia 1.14.0-rc1's own code on all inputs, with powers limited to the literal exponents -2 to 3. The one gap: Verne gives no answer for a literal exponent below -2.

| Function | Proved statement · function type ID / moves | Hand | Script |
|---|---|---:|---:|
| `mod` | `Division.modulo` 113 / 62 | 106 | 7 |
| `rem` | `Division.remainder` 114 / 4 | 26 | 7 |
| `div` | `Division.div` 176 / 4 | 44 | 7 |
| `fld` | `Division.fld` 179 / 579 | 95 | 7 |
| `cld` | `Division.cld` 189 / 235 | 98 | 7 |
| `<=` | `Le.le` 135 / 4 | 20 | 0 |
| `!=` | `Ne.ne` 119 / 12 | 19 | 0 |
| `<<` | `Shifts.shl` 161 / 228 | 0 | 15 |
| `>>` | `Shifts.sshr` 156 / 228 | 0 | 15 |
| `>>>` | `Shifts.ushr` 201 / 228 | 0 | 15 |
| `x^0, x^1, x^2, x^3` | `Powers` 219 / 22, 221 / 11, 210 / 15, 223 / 31 | 65 | 0 |
| `x^-1, x^-2` | `Inverse` 226 / 52, 231 / 57 | 74 | 0 |
| `string(x)` | `String.string` 114 / some finite n | 430 | 1333 |
| Shared | Setup, guards, rounding, counts, headers | 340 | 28 |

## What agrees

Proofs are in [Common](src/Common.antt), [Named](src/Named.antt) and the modules in the table. For `mod` the two statements are

```antt
Division.modulo : Pair 113 62 (named_op "mod")
Modulo.modulo   : Pair 113 62 h.modulo
```

Here `h` is the imported `Rattle.base.specs.Int64`. Expand `Pair f n (named_op name)` as follows.

* For any host and any natural numbers x and y below 2^64, boot the exported function object of type f on the two `Int64` bit patterns.
* Drive thread zero for n moves with the definition's `ours` choices. The budget need not be minimal. The conversation must stay empty.
* `Agrees` compares that result to `Builtins.call_full (bytes name) [ int x, int y ]`. It requires a finished return with the right tag and bits (`Bool` uses 0 or 1, `Float64` uses `to_bits`), or the uncaught fieldless `DivideError` for `divide_error`. For a string it requires a returned `String` reference and a successful `read_text` of exactly the specified bytes in that final state. No other outcome qualifies.

[Modulo](src/Modulo.antt) proves that dividing by zero raises `DivideError`. Otherwise `Base` adds the divisor to the signed remainder exactly when that remainder is nonzero and the signs differ. The proof turns the high bit of their XOR into this sign test. It covers even `mod(typemin(Int64), -1) == 0`. [Divide](src/Divide.antt) and [Guard](src/Guard.antt) account for the overflow exception in `div`, `fld` and `cld` on that same pair.

[Powers](src/Powers.antt), [Inverse](src/Inverse.antt) and [String](src/String.antt) prove the same relation with one argument. `Literal` starts at a Julia wrapper for each exponent. `String.string` starts at `Base.string` with default arguments and supplies a finite move count for each input. It uses DigitsImage. All other IDs use MethodsImage.

The names used here include Verne's builtin lookup. For nonnegative literals Verne calls `^`. For negatives it calls `literal_pow` with the function and two integers. Julia lowers the wrappers to `literal_pow` with a `Val` (`crates/verne/eval/specs/Builtins.antt:1949–1950`, `crates/verne/ast/specs/Lib.antt:177–188`, `crates/verne/lower/specs/Desugar.antt:1327–1338` and rc1 `base/intfuncs.jl:470–492`). These six exponents are Julia's specialized cases for `Int64`. There is no claim for a variable exponent or other literals.

## A difference

We ran the three lines of [unsupported.jl](unsupported.jl) with rc1.

```julia
x = 2
y = x^-3
println(y)
```

```sh
nice -n 19 "$HOME/.local/opt/julia-1.14.0-rc1/bin/julia" -O1 --startup-file=no --threads=1 -C x86-64 unsupported.jl
```

It printed `0.125`. `Powers.minus_three` proves that Verne yields `thrown unsupported`. `Powers.unsupported_negative` proves that outcome for every `Int64` base and every negative `Int64` literal below −2. Julia uses `Float64` raised to an integer here (rc1 `base/intfuncs.jl:483–492`). Verne explicitly leaves this case out and gives no numeric answer (`crates/verne/eval/specs/Builtins.antt:1685–1706`).

## Reproduce from an empty work folder

The image hashes below match the exporter at `273dba3b1`. **With today's exporter both fail, and `check.sh` stops there, before it checks a proof.** Its function `detours` has moved from line 624 to 625, and that number is part of a name and a comment in the images. Nothing else in them differs: with 624 put back, both hashes match. To repeat the check, take `definition/tools` from `273dba3b1`. On a fresh checkout, [check the definition](../definition/README.md) first to write its project file for `moves.ts`.

Use an absolute `EVAL_WORK` directory outside the checkout. Set `JULIA`, `ANTT` or `RATTLE` to override the shell scripts' defaults. Run `./image.sh` again if you have older exports, which contain checkout paths.

```sh
nice -n 19 ./image.sh
nice -n 19 bun generate.ts
nice -n 19 bun moves.ts
nice -n 19 bun writer.ts
nice -n 19 ./check.sh --no-cache src
wc -l src/*.antt *.ts
```

When this was written we ran these commands in the original checkout and in a copy under a different path. Both exports matched [image.sha256](image.sha256) in both places. Regeneration left the proofs unchanged. AnTT accepted 2,819 declarations in 30 modules, zero with holes, and elaborated all 401 dependency modules.

Sample calls collect methods. The proofs use the images, never the lists of expected sample answers ([image.sh](image.sh#L4), `../definition/tools/export.jl:1229–1287` and [check.sh](check.sh#L7)). In each image Julia includes the checkout path in two comments about `detours`. `image.sh` makes just these paths relative, keeping the file and line. `check.sh` verifies the full files before building a fresh AnTT project.

The project links to the original definition and spec files, including Base, Int64, Print, Ops and Builtins ([mount.ts](mount.ts#L25) and [types.ts](types.ts#L7)). The standalone namespace imports only the needed children of core, std and eval. The script reconstructs the required Rattle types, constants and tables from source. The export, that reconstruction and AnTT's native extensions are trusted. The theorems cover booted calls in the pinned images. They do not verify the exporter, an arbitrary caller's state, compilation or the shipped binary.

## What can be generated

`../unknown-inputs/flatten.ts` already follows both sides of a test. It stops at throws on unknown values and reads of unknown objects (lines 1–5 and 184–193). The first three calls show what to add.

1. Export exceptional paths too ([methods.jl](methods.jl#L22) and rc1 `base/div.jl:470–495`). For example, `fld` and `cld` need an actual constructor call (`MethodsImage.antt:6086`). Find the function ID in the export. Reduce from boot until an unknown blocks the next move.
2. Split the effect of a checked primitive into a throw and a returned value. [Remainder](src/Remainder.antt), [Divide](src/Divide.antt) and [Modulo](src/Modulo.antt) prove this. For `ifelse`, split the condition inside the value. `Common.cut` resumes at that instruction. AnTT checks the step by reduction. Lift each equality through the remaining drive with `ap` and check both endings. This leaves the arithmetic guard and result to prove.
3. [generate.ts](generate.ts#L15) reads IDs, emits the five links to the named calls and writes all three shift proofs from recipes and sample step counts. It does not discover where to split. [Counts](src/Counts.antt) proves the handling of negative counts through −2^63 and magnitudes ≥64. [Rounding](src/Rounding.antt) shares one fact between `fld` and `cld`. For positive a and b, one plus (a−1) ÷ b equals a ÷ b at a multiple and its successor otherwise. The adjusted dividend also passes the division guard.

`string` is proved through [Sizes](src/Sizes.antt), [Width](src/Width.antt), [Table](src/Table.antt), [Writer](src/Writer.antt) and [Pairs](src/Pairs.antt). For nonzero inputs the bit length leaves two candidate widths. The proofs check 64 bit positions, 20 powers of ten and all 100 digit pairs. The numbers of moves between the points that these proofs name are in [Moves](src/Moves.antt). After a change of the definition or the exporter, [moves.ts](moves.ts) counts them anew on seven runs, and AnTT checks them. The writer is unrolled for both signs at lengths 1 through 19, with the digits symbolic. The stores, including a minus sign overwriting a digit, are related to `Print.decimal_go`. Zero finishes separately in 1,260 moves (rc1 `base/intfuncs.jl:983–1018,1101–1112` and `crates/verne/base/specs/Print.antt:15–25`).

## How lines are counted

`wc -l src/*.antt *.ts` counts physical proof lines with imports, comments and blanks. We omit the 29-line module index, exports, generated Rattle context and scripts. The two proof generators themselves take 85 and 93 lines, and moves.ts 123. The table totals 1,317 hand lines and 1,441 generated lines.

* Shared hand lines are Common, Named, Guard, Rounding and Counts. Division and Shifts include 13 and 15 shared header lines. Individual blocks include their leading blank.
* Floor goes with Fld and Ceiling with Cld. Powers includes the literal interface and the coverage result. Inverse covers both negative powers.
* String includes Cases, Strings, Sizes, Width, Table, Pairs and String. [writer.ts](writer.ts#L1) emits Writer (1,236 lines) and the 34 lines marked as generated in Width (32–49 and 86–89) and Table (46–57). moves.ts emits Moves (63 lines).

For a similar checked primitive we expect 26–44 hand lines and 7 generated, using `rem` and `div` as bounds. A simple comparison took 19–20 hand lines. Another shift with the same control flow would probably cost one row of TypeScript and 15 generated lines. A new loop needs its own bound and a proof about the memory it touches.
