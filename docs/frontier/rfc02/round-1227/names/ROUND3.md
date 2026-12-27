# Two visits suffice. A successful lookup can still mislead an import.

**The two-mode search needs no depth limit.** *Proved* in [Lookup.exact](./round3/src/Lookup.antt). For every log prefix, place and forbidden path, the new search matches every completed old search. It preserves the exact value and source on success. It drops the diagnostic owner on failure.

[The whole rule on one page](./round3/RULE.md) uses the four tables. Start visible. A known absence suppresses missing-data notices below it. Mark before descending. A visible visit covers both modes. A suppressed visit covers only itself. A later path may upgrade it.

*Proved* in [Finite](./round3/src/Finite.antt), [Direct](./round3/src/Direct.antt), [Twice](./round3/src/Twice.antt) and [Eventually](./round3/src/Eventually.antt). Every fresh descent consumes one place from a finite set of import targets, exports and the root. Each lookup expands a place at most twice without building a path tree. The bound excludes list scans and proof costs. All sufficiently deep old searches agree.

*Proved* in [Band](./round3/src/Band.antt) and [Proof](./round3/src/Proof.antt). Combine offers in depth-first order. Parentheses do not matter. **X Y X gives exactly X Y**, even when two equal values have different binders. Both searches skip ancestors. When a visit reaches a finished place in a covered mode, its offer has already counted and its children are already marked in the required mode.

*Proved* in [Domain.exact](./round3/src/Domain.antt) and [Cases](./round3/src/Cases.antt). Named imports give the old events and stops when both endpoint searches finish. Edition 1.13 requires that no alias was ever installed at the synthetic module `NOWHERE`. The rule passes `lost` and `changed` and restores **1** after 19 relays in both editions. The proofs take module numbers as given and omit source translation and warnings.

## A third attack, on the image

```julia
baremodule P; export +; const (+) = 1; end
using .P
isdefined(@__MODULE__, :+)
```

*Ran* in Julia rc2. Main sees two competing exports and returns **false**. *Proved* in [Partial](./round3/src/Partial.antt). The same name operations on the saved length image return **true**. The image contains `Base.+` but omits its export. Supply just that fact and get false. A fresh image for this program might already include it.

*Proved* in Partial and *ran* [a reimport](./round3/hidden.jl) on rc2. A client points to `A.+`. A starts using Base and P. Asked to switch to `P.+`, both rules compare 1 with 1 and switch. Julia sees the clash and keeps A. Defining `A.+` as 2 exposes the difference, **1 instead of 2**. Neither import saw `not_here`.

**Build a loader that asks before committing.** *Proved* in [Relink](./round3/src/Relink.antt) and [Ask](./round3/src/Ask.antt). Two ordinary endpoint searches cover every dependency of that import, including the masked search. At visited places without a local binding, flag missing locals and missing provider exports in partial modules. Here the list is just `Base.+`. Confirm both fields at each flagged place. Filling other missing bindings or exports then preserves the decision if uses, partial markers and known absences stay fixed.

## Which changes commute

*Proved* in [Swap](./round3/src/Swap.antt). Two fixed imports that succeed separately in the same world commute if neither destination occurs in the other’s two searches. After both run, all lookups and later fixed import sequences agree. Intermediate worlds can differ. *Ran* [both orders](./round3/swap.jl). Two clients of one source both see 2. Move the reexporter’s import past a client’s and the client sees 1 instead of 2.

*Proved* in [Export](./round3/src/Export.antt). Adding exports alone cannot cure a clash. Permuting plain uses preserves agreement and successful source, with the other tables fixed. *Ran* the split export in both orders. Both gave undefined, 1, undefined. With [equal types](./round3/order.jl), Julia chooses the later binder. The rule chooses the first (*proved* in Cases).

*Ran* [`./docs/frontier/rfc02/round-1227/names/round3/check.jl`](./round3/README.md#reproduce). Three Julia test modules passed. AnTT checked 490 declarations without cache, rejections or holes. An extra tuple also causes a spurious TypeError (*proved* and *ran*, [proposals](PROPOSALS.md)).
