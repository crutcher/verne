# Two passing tests can supply each other’s missing case

*Ran.* Julia tests a contiguous view of these bytes for valid UTF-8. It separately tests unsigned view indices. Put the two together and **both Julia 1.14.0-rc1 and rc2 throw on valid input**.

```julia
b = UInt8[0xe0, 0xa0, 0x80]
v = view(b, UInt(1):UInt(3))
isvalid(String, view(b, 1:3))  # true
isvalid(String, v)             # MethodError
```

*Read.* The tests are `test/strings/basic.jl:633–637,652–657` and `test/subarray.jl:601–605`. The docstring explicitly includes contiguous subarrays (`base/strings/unicode.jl:34–39`). Paths here are under the installed rc2 `share/julia`.

## One change, three broken promises

*Ran.* From the repository root, repeat both releases on one core with

```sh
nice -n 19 taskset -c 6 bun docs/frontier/rfc02/round-1227/programs-that-agree/round2/cross.ts
```

[The replay](./round2/cross.ts) uses selected assertions and inputs from Julia’s tests. It checks equal bytes and axes, the same parent, contiguity and stride one. For the four functions in the table, `which` reports the **same public method** across the views.

| Observation | Ordinary Int or Int32 range | UInt or Int128 range | Int32 bounds, Int length |
|---|---|---|---|
| `isvalid`, 128 ASCII bytes tested singly | pass | pass | pass |
| `isvalid`, 128 other single bytes and 256 three-byte cases | pass | 384 MethodErrors | 384 MethodErrors |
| `hex2bytes` on a view of `b"012345"` | pass | TypeError | pass |
| `ncodeunits(StringView(v)) isa Int` on a view of “foo” | true | false | true |
| `isempty` on that same nonempty string | false | TypeError | false |

*Ran.* Counts are per representation per release. The triples include 32 valid and 224 invalid cases. In the ordinary ranges, bounds and length changed type together. Even `Int32` endpoints gave native `Int` bounds and length here. The last column uses an internal `IdentityUnitRange` to change just the bounds to `Int32`. **UTF-8 validation still fails. The length failures disappear.** The failures need no private constructors.

*Read.* The non-ASCII path hands both bounds to an `Int`-only helper (`base/strings/string.jl:444–458,481`). The hex decoder documents even-length iterables of hex digits but asserts `length(s)::Int` (`base/strings/util.jl:1195–1207,1237`, `test/strings/util.jl:763–767`). The string interface specifies `ncodeunits(::AbstractString)::Int` and `isempty` relies on it (`base/strings/basic.jl:46,181`). `StringView` returns its input’s length directly (`base/strings/stringview.jl:86`).

*Ran.* The most deceptive pass was `ncodeunits(s) == length(v)` from `test/strings/stringview.jl:92–96`, applied to the view from lines 39–40. Even `===` passed. Both sides supplied the same wrong type for the string contract. Converting the string back to bytes passed too. Asking `isempty` exposed the exception. Separately, `hex2bytes!` with a supplied destination decoded the same six bytes that defeated `hex2bytes`.

## Can you safely supply the first default yourself?

*Ran.* I [set the falsification criteria first](./round2/KILL.md) in `76dd02719`. Grouping Base methods by function and source location gave 38 sites with at least three argument counts. Among 72 intermediate methods I found nine directed signature overlaps and no example of an existing rival changing the answer. A helper given only the conjecture suggested checking **a call with no applicable method**.

*Ran.* With the unsigned view above, `Base._isvalid_utf8_dfa(Base._UTF8_DFA_ACCEPT, v)` throws for **four** arguments. Supply exactly the first default, `firstindex(v)`, and it throws for **three**. Catching and printing `length(e.args)` distinguishes them. Supplying both bounds as `Int` works. This refutes equivalence including exception payloads. It leaves the claim for applicable defaults open.

*Read.* The helper declares both bounds `::Int` (`base/strings/string.jl:417`). The public failure occurs earlier, at the call on line 455 to the method on line 458. It is independent of default forwarding. Julia’s `test/keywordargs.jl:57–64` checks every legal argument count for one function, but its tuple results cannot distinguish these forwarding policies.

## What to build

*Guess.* Replace the one-program checklist with a generator. Give each rule a change that preserves its premise, and a consumer that depends on its promise. Run the combinations on Julia even where Verne refuses. Keep the smallest distinguishing programs. Here one extra view separated two explanations that another 256 byte values could not.
