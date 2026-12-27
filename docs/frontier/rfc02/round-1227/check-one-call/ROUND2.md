# Six out of twenty. Only one varies.

**Ran.** The frozen checker scored **0/20**. The new one checked **six
whole signatures** and zero counterexamples. Five admit a single tuple
of type objects. Only `isbits(::Int64)` takes varying data. Strings
stopped 11 callers. They yielded **zero** whole signatures.

**Proved.** We can check a shortcut inside a program we cannot finish.
In `iterate(s, 1)`, Julia takes different paths for ASCII and stray
continuation bytes. Below 192, shift the first byte left 24 bits to
make a Julia character. Return it with index two. Even malformed
text works.

I wrote a guard. `Caller.antt` checks its optimized statements.
In 25 moves they reach the **same complete caller state** as the
original in 707 or 728. Only the header and first byte matter. The
suffix, heap beyond that and caller stack are unknown. Other indices,
empty strings and higher bytes decline with the caller intact.
Length must fit an Int64.

**Ran.** I froze a trace at `79949ff97` excluding the two training
runs. Inside the other 15 safe tickets, including stopped prefixes,
the string guards saw nine calls, all iteration. Three hit, inside
complex parsing and padding. **Proved.** Generated `Corpus.antt` checks
all nine argument snapshots. The enclosing programs remain unchecked.

## A billion strings can be the wrong billion

**Ran.** My first iteration guard admitted every five-byte string
starting with 0x81. For `length("julia")`, the first four bytes below
192 suffice. Together they hit 2,050 of 2,593 nearby probes, yet
only **1/53** other literal sites.

I froze the wider guard above at `7cf99b9ff` after seeing those counts.
Iteration went from 0/44 to 13/44. Length stayed at 1/9. Compiled and
interpreted closures agreed, and every hit agreed with Base.
**Read.** All 13 are neighboring tests. The length hit repeats
`"julia"` on the same line (rc1 `test/strings/basic.jl` 1048–1075,
`stdlib/v1.14/Pkg/src/Operations.jl` 5145). No hit crossed files.

**Proved.** `Corpus.antt` checks every decision. All 14 skipped calls
were live at 600 moves. Once per site, charging even misses, that saves
at least **7,053 definition moves** (14 × 601 less 44 × 25 and 9 × 29).
This excludes entering the guard and choosing the next action.

## The draw and every stop

**Ran.** `307d31efe` froze the rule, script, population and lot before
inspection. We parsed literal calls in rc1's base, test and stdlib
against stock Base. Of 1,351 signatures, 122 had a direct inferred
call to a method with nonzero purity bits. We drew 20 of 70 caller
definitions, all in Base, from 14 test and six stdlib sites. The tracer
saw the chosen edge in 15. Isolation misses shadowing and favors simple
calls. No claim that marks caused the optimizations.

**Ran.** First stops were String (11, three also take types), types
alone (5), tuple (1), character (1), Boolean read as integer (1) and
AnTT's 50-million-step limit on power (1). Preserving tags got
tickets 1, 3, 8, 9, 12 and 17 through. Remaining stops by how many
would clear one obstruction, numbered as in `docs/frontier/rfc02/round-1227/check-one-call/round2/lot.tsv`.

| Still needed | Caller and stop |
|---|---|
| More paths (3) | 10 iteration beyond the first-byte case |
| | 14 length outside the five-byte guard |
| | 16 power beyond exponent 30 |
| Longer trace (3) | 2 edition parser hit 30,000 steps before the edge |
| | 4 complex parser hit 30,000 after the edge |
| | 6 next product hit 30,000 after the edge |
| Host model (3) | 5 file write skipped |
| | 11 terminal database lookup skipped |
| | 15 directory change skipped |
| Result objects (2) | 7 padding returns a string |
| | 20 name demangling returns a string |
| Error (1) | 13 version parser throws |
| Address (1) | 18 C conversion returns a pointer, edge untaken |
| Search (1) | 19 last match checked only at the sampled pair |

**Proved.** Generated `Decision.antt` checks three stock returns and
three optimized constant proposals. Four point checks score nothing.
`Retry.antt` checks fallback for 10, 14 and 16. **Ran.** The script
turned AnTT's expression for `x^30` into seven multiplies.
**Proved.** `Exponent.antt` covers every Int64 base and `literal_pow`.

**Read.** The score compares quiet returns and old objects on one image
(`src/Compare.antt` 12–24). Fresh objects, interrupts, image completeness,
translation and native code are outside. **Guess.** Automate local
proofs next. Demand savings in other callers.

**Ran.** `bash docs/frontier/rfc02/round-1227/check-one-call/round2/run.sh` reproduced the draw and checked
2,150 declarations without cache or holes. For the original reader
use `bash docs/frontier/rfc02/round-1227/check-one-call/round2/baseline.sh`.
