# dispatch: proof ledger

What `dispatch` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `dispatch.code` | `dispatch`, `covers`, `live`, `verdict`, `applicable`, `static_params`, `static_slots`, `beats3` and `beats`, and the cache's `new_cache`, `probe`, `remember` and `dispatch_cached`, are their specs (`specs/Lib.antt`), in a well-formed store of at most `2^32` nodes | proved: `dispatch` | `types.fast-sub`, `types.specific` |
| `dispatch.runs` | the entry `dispatch` runs is applicable, and beats every other applicable entry | proved: `dispatch-runs` | `dispatch.code` |
| `dispatch.near` | an entry that a search passes over by its first slot alone (`slot_misses`) has the verdict `No`, for every store, table, world and type (#1175) | proved: `slot-missed` | `dispatch.code` |
| `dispatch.none` | when `dispatch` finds no method, no entry is applicable | proved: `dispatch-none` | `dispatch.code` |
| `dispatch.ambiguous` | when `dispatch` reports an ambiguity, the entries it gives are the applicable ones, there is one at least, and none of them beats every other | proved: `dispatch-ambiguous` | `dispatch.code` |
| `dispatch.gave-up` | when `dispatch` gives up, an entry's verdict gave up, or the comparison of two applicable entries did (#1234) | proved: `dispatch-gave-up` | `dispatch.code`, `types.sub_closed-ok` |
| `dispatch.static-params` | the membership witnesses `static_params` gives are its entry's verdict's (#1234) | proved: `static_params-env` | `dispatch.code` |
| `dispatch.closed-decided` | a table of Stage A signatures never gives up: `dispatch` decides it as before `where` signatures (#1234) | proved: `closed-decided` | `dispatch.code` |
| `dispatch.cache` | a call through the leaf cache (`dispatch_cached`, `specs.through`) gets `dispatch`'s answer after the store's check, while the cache holds for the store, declarations and table (`specs.CacheOk`); and the cache holds after (`keeps-through`); an empty cache holds for anything (`empty-ok`) | proved: `through-ok` | `dispatch.code` |
| `dispatch.world-frame` | entries whose first world is after `w`, appended to the table, change no dispatch in `w` (#2111; Juliette's context irrelevance, *World Age in Julia* Lemma 4.4): a claim about a call in world `w` survives later definitions | proved: `world-frame-all` | `dispatch.code` |
| `dispatch.function-frame` | entries that a call misses by its function, its number of arguments, or an argument outside its type or its variable's upper bound, closed or a type name's (`misses`: `is_sub` for a closed signature, `shape_out` for one with a `where`), appended to the table, change no dispatch of that call in any world: not the method, not an error, and not whether it gives up (#3782) | proved: `function-frame-all` | `dispatch.code`, `types.shape_out-ok` |
| `dispatch.miss-growth` | a call that misses a method as `misses` says misses it in every larger program, whatever the method's other bounds are (#3782) | proved: `misses-more` | `dispatch.function-frame` |
| `dispatch.growth` | the same acceptance and refusal flags on old entries, definite misses on appended entries and unchanged comparisons of distinct applicable indices preserve the result (#3782) | proved: `frame` | `dispatch.code` |
| `dispatch.unary-growth` | a unary method with closed bounds and a strict lower match keeps its witness under growth, for an argument with no union in it, such as a tuple (`firm`), given canonical handles and the old subtype tests (#3782) | proved: `grows` | `dispatch.growth` |
| `dispatch.compare-growth` | two closed signatures, one below the other, compare in every larger program as before (`compared`), so a call whose applicable methods are such pairs keeps its pick, its lack of a method or its ambiguity (#3782) | proved: `several` | `dispatch.growth`, `types.gspecific-od-obviously_disjoint` |
| `dispatch.julia` | `dispatch` picks as Julia 1.14 does | checked: `dispatches_as_julia`, `redefinition_wins_by_world`, `where_signatures_dispatch_as_julia`, and `difftest types` ops `dispatch` and `wdispatch` (#1234) | `dispatch.code`, `types.specific-julia` |
| `dispatch.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
