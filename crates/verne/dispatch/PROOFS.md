# dispatch: proof ledger

What `dispatch` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `dispatch.code` | `dispatch`, `live`, `verdict`, `applicable`, `static_params`, `static_slots`, `beats3` and `beats`, the open-type call's `dispatch_open` and `static_slots_o`, and the cache's `new_cache`, `probe`, `remember` and `dispatch_cached`, are their specs (`specs/Lib.antt`), in a well-formed store of at most `2^32` nodes | proved: `dispatch` | `types.fast-sub`, `types.specific` |
| `dispatch.runs` | the entry `dispatch` runs is applicable, and beats every other applicable entry | proved: `dispatch-runs` | `dispatch.code` |
| `dispatch.near` | an entry that a search passes over by its first slot alone (`slot_misses`) has the verdict `No`, for every store, table, world and type (#1175) | proved: `slot-missed` | `dispatch.code` |
| `dispatch.none` | when `dispatch` finds no method, no entry is applicable | proved: `dispatch-none` | `dispatch.code` |
| `dispatch.ambiguous` | when `dispatch` reports an ambiguity, the entries it gives are the applicable ones, there is one at least, and none of them beats every other | proved: `dispatch-ambiguous` | `dispatch.code` |
| `dispatch.gave-up` | when `dispatch` gives up, an entry's verdict gave up, or the comparison of two applicable entries did (#1234) | proved: `dispatch-gave-up` | `dispatch.code`, `types.sub_closed-ok` |
| `dispatch.static-params` | the membership witnesses `static_params` gives are its entry's verdict's (#1234) | proved: `static_params-env` | `dispatch.code` |
| `dispatch.closed-decided` | a table of Stage A signatures never gives up: `dispatch` decides it as before `where` signatures (#1234) | proved: `closed-decided` | `dispatch.code` |
| `dispatch.cache` | a call through the leaf cache (`dispatch_cached`, `specs.through`) gets `dispatch`'s answer after the store's check, while the cache holds for the store, declarations and table (`specs.CacheOk`); and the cache holds after (`keeps-through`); an empty cache holds for anything (`empty-ok`) | proved: `through-ok` | `dispatch.code` |
| `dispatch.world-frame` | entries whose first world is after `w`, appended to the table, change no dispatch in `w` (#2111; Juliette's context irrelevance, *World Age in Julia* Lemma 4.4): a claim about a call in world `w` survives later definitions | proved: `world-frame-all` | `dispatch.code` |
| `dispatch.open-runs` | the entry a call with an open type at one position runs (`dispatch_open`, `dispatch_o`, #1503) has `verdict_o` `Yes` and beats every other such entry; none gave up | proved: `dispatch_o-runs` | `dispatch.code` |
| `dispatch.open-none` | when such a call finds no method, no entry's `verdict_o` is `Yes`, and none gave up | proved: `dispatch_o-none` | `dispatch.code` |
| `dispatch.open-gave-up` | when such a call gives up, an entry's `verdict_o` gave up, or the comparison of two applicable entries did | proved: `dispatch_o-gave-up` | `dispatch.code` |
| `dispatch.open-julia` | `verdict_o`, and the refutations beside `sub_closed` (`closed_out`, `callee_apart`, `arity_out`, `rest_out`), answer as Julia 1.14's subtyping of the call against the signature does, by the argument in the section head of `src/lib.rt`'s open-type call | checked: `open_type_calls_dispatch_as_julia` | `dispatch.open-runs`, `types.sub_closed-ok` |
| `dispatch.julia` | `dispatch` picks as Julia 1.14 does | checked: `dispatches_as_julia`, `redefinition_wins_by_world`, `where_signatures_dispatch_as_julia`, and `difftest types` ops `dispatch` and `wdispatch` (#1234) | `dispatch.code`, `types.specific-julia` |
| `dispatch.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
