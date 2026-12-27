# Which two characters can never be neighbours?

*Ran.* **Two distinct bugs in 232,311 directed trials.** On a follow-up draw, a rule about two neighbours predicted **all 404 failures on 6,720 longer strings**, with zero false alarms. Rejecting every invalid string would flag 3,716 extra cases.

## An index that cannot exist

```julia
s = "\xa5\xc3"
s[reverseind(s,1)] == reverse(s)[1]   # false
```

*Ran.* Reversing two malformed characters puts their bytes together as **å**. Neither input character is å. This happens on 1.10.11, 1.13.5 and 1.14.0-rc2.

*Read.* Julia tests the equation on valid strings and separately tests two malformed characters in this order of byte classes (`test/strings/types.jl:285–292`, `test/strings/stringview.jl:237`). The promise covers every reversed index (`base/strings/basic.jl:724–728`). Julia accepts every byte sequence and takes the longest matching prefix (`manual/strings.md:410–424`). **The unconditional guarantee is the bug.**

*Proved.* In [a model of those byte patterns](./round3/src/Lib.antt), tag each decoded character as a partial prefix, a lone continuation, or closed. A tag sequence of any length is possible **if and only if** no partial prefix immediately precedes a lone continuation. They would fuse. AnTT checked both directions from scratch (`necessary`, `sufficient`).

*Ran.* The generator reads nine answers from AnTT and looks for the forbidden pair **backwards** in the input. This prediction about Julia is empirical. In 403 of the 404 longer failures an output character was missing from the input. In the last, `9f f0 f0 9f` reversed to `f0 9f f0 9f`. The same character now appeared twice.

## Yield on 1.14.0-rc1

*Ran.* I fixed the [draw and verdicts](./round3/DRAW.md) before execution, then did the same for the [search](./round3/FOLLOWUP.md) and [longer draw](./round3/PREDICT.md). Count one trial per changed test, edited script or law checked on one input. Times include startup and compilation.

| Draw | Trials | Differences | Bug cases | Allowed | Open | CPU / elapsed min |
|---|---:|---:|---:|---:|---:|---:|
| Vectors, strings and backings | 192 | 14 | 4 | 10 | 0 | .207 / .233 |
| All byte pairs × three laws | 196,608 | 10,752 | 3,584 | 3,584 | 3,584 | .011 / .012 |
| Nine outside scripts | 119 | 0 | 0 | 0 | 0 | .036 / .043 |
| Searches and lazy iteration | 28,672 | 0 | 0 | 0 | 0 | .010 / .012 |
| Longer strings from 82 byte literals | 6,720 | 404 | 404 | 0 | 0 | .009 / .011 |
| **Total** | **232,311** | **11,170** | **3,992** | **3,594** | **3,584** | **.273 / .310** |

*Ran.* **`one(StringView(0x01:0x00))`** throws `MethodError` on rc2. An empty product of this already empty string’s type also fails. Both older releases lack StringView. On rc1 a range, a view and two test wrappers all failed.

*Read.* The empty string is the multiplicative identity. Julia calls `V()` on the backing type. A range has no such constructor (`manual/strings.md:528–530`, `base/number.jl:368–385`, `base/strings/stringview.jl:97–102`).

*Read.* The manual allows “indices that start at something other than 1”. Vectors use “the array's native indices” (`manual/interfaces.md:394–398`, `devdocs/offset-arrays.md:79`, `base/abstractarray.jl:3142–3145`). After malformed concatenation “its number of characters may be lower” (`manual/strings.md:482–508`). *Ran.* Translating keys and axes resolved all ten offset differences. All 3,584 shorter joins preserved the bytes.

*Ran.* **Open.** On all three releases `filter(!isvalid,"\xc3x\xa5")` yields `"å"`, then `""` on a second pass. This second change occurred in 1,920 of 3,584 cases. *Read.* Removing elements (`base/array.jl:3019–3022`) and concatenating survivors give competing readings.

*Ran.* All 119 combinations of renaming locals, swapping definitions, adding unreachable methods and wrapping expressions in functions called once matched the archived stdout and successful exit. [Separately](PROPOSALS.md), 272 of 273 archive ids with failed attempts also had answers.

*Guess.* Generate neighbours a result type cannot hold. Compare lazy iteration with writing a new string. Count each broken promise once.

*Ran.* Full replay with controls, release checks and proof took 0.401 CPU minutes and 0.562 elapsed minutes.

```sh
nice -n 19 taskset -c 6 bun docs/frontier/rfc02/round-1227/programs-that-agree/round3/run.ts
```
