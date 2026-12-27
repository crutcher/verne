# Which successful calls survive an upgrade?

**Protect the calls that worked.** A working call must keep its method,
including one supplied by a client. A new ambiguity counts as a break.
Let a missing or ambiguous call start working.

**Proved** in the model below. To protect **all** such calls when adding
one new signature, use only old methods that accept every call the new
method accepts. Take their narrowest type in each argument position,
starting with Any. **Accept exactly when this reconstructs the addition.**
No client list is needed.

Given `(Integer,Any)` and `(Any,Integer)`, adding `(Integer,Integer)`
is safe. A previous winner on two integers already had to beat or
equal both methods. Even a client that resolved part of the ambiguity
keeps those calls. **Read** Julia rc2 uses this shape for `==` on
Missing and WeakRef in `share/julia/base/missing.jl` 74–79 and
`gcutils.jl` 37–39.

## Why the test is exact

Use ordinary type names, single inheritance and fixed arity. One method
beats another if it is at least as narrow everywhere and narrower
somewhere. Both versions see the same types. Clients can add subtypes
and any unchanged methods in this fragment. Clients must avoid every
signature in either version. Each table has distinct signatures.

**Proved** [Corner.reconstruct](./src/Corner.antt#L108) assumes a
representative call and the intersection of its old matches.
[Product](./src/Product.antt#L70) checks the key property. Use a
fresh direct concrete child for each abstract slot of the addition,
assuming such children are possible. Keep concrete slots as given.
Exactly the old methods covering the addition apply. The reconstructed
tuple is their [intersection](./src/Product.antt#L17).

If reconstruction fails, that tuple wins the representative call
if present. Otherwise supply it as **one client method**. It wins
before the edit and loses afterward. [Upgrade](./src/Upgrade.antt#L83)
shows that any loss needs at most one client method to expose it.

**Proved** [Corner](./src/Corner.antt#L43) and
[Product](./src/Product.antt#L48) give the conditions for batches
and protected patterns. Test one representative per edited row in
the overlap. A removed or replaced row must not win there. Simultaneous
additions can reserve proposed client signatures. **Read**
[upgrade.ts](./upgrade.ts#L61) 61–112 counts the remaining
possible winners and returns witnesses. AnTT does not check the
[TypeScript code or translation from names](./UPGRADE.md).

**Proved** [Selection](./src/Selection.antt#L158) transfers
preservation to the definition's `choose`, given exact matches,
settled comparisons agreeing with the order and aligned identities
and static parameters. [Repair](./src/Repair.antt#L131) checks
these premises for one client call. [Outside](./src/Outside.antt#L81)
needs no order law. In one history, if every row whose visibility
changes definitely misses, even complex clients keep the entire
choice. Equal refusals certify no success.

## Evidence and a surprise

**Ran** `nice -n 19 docs/frontier/rfc02/round-1227/upgrade/replay.sh` from the root. AnTT checked
29 modules including prior work, without cache reads or holes. [Enumeration](./verify.ts)
over four binary library signatures, four patterns and all legal
client subsets over three names agreed on all 1,024 comparisons.
Of 780 failures, 80 escaped testing old successes in the library
alone. All 1,276 witnesses replayed in the model. [Julia rc2](./clients.jl)
matched 36 fits and 49 ordered comparisons. For example, add
`(Int64,Any)` to the original pair above. On Int64 and a fresh child
of Integer the library alone stays ambiguous. A client method
`(Integer,Integer)` goes from winning to ambiguous.

**Ran** [Source survey](./survey.ts) across five installed Julia
stdlib snapshots from 1.10.11 to 1.14.0-rc2. Group changes by release
pair, package and function. In 86 of 123 groups, every added or removed
simple `Base.name` head named a same-package struct in a required slot.
Of 160 additions, 119 did. We saw 57 with a nonparametric struct
and 43 with a newly seen name. The counts can overlap.
These are spelling matches. The filter misses complex
heads. **Guess** this supports checking calls outside owned families.
It cannot tell us how often the intersection test passes.

**Proved** [Limits](./src/Limits.antt#L26). On Int8, add
`Union{Integer,String}` to `Integer`. A client
`Union{Int8,AbstractString}` beats Integer, which beats the addition,
yet the client fails to beat the addition. The definition goes from
client to ambiguous. **Ran** [order.jl](./order.jl) in separate
rc2 processes. All six comparisons agreed. With no prior call the
new call was ambiguous. Calling once before the edit left the client
winning afterward, even with `invokelatest`. Cause open. This is
outside the nominal fragment. Julia agreement is unproved.

## One-day first test

**Ran** [Three surveyed showerror additions](./exceptions.jl)
as separate edits on fresh functions, using rc2 signatures. Each
replaced the fallback. With a client `(ProbeIO,Exception)`, each
made a working call ambiguous. A different exception kept its method.
[Printf](PRINTED.tsv) also shows why dispatch is the limit. Method 16
stays but prints different text.

**Guess** try the first ten simple additions on the next transition.
Use the [table capture](./showerror.jl#L5) 5–41 and
[witness checks](./verify.ts#L128) 128–151 as templates, about
40 and 25 lines. Require aligned types and full tables. Return unknown
on unsupported signatures. Replay with and without a prior call.
A lost winner after a pass or an impossible witness inside the model
refutes the test. A Julia mismatch challenges the translation or runtime
agreement.
