# xir: proof ledger

What `xir` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `xir.embed` | `embed` is `specs.embed`: each statement as `julia`, the other fields as they are | proved: `embed` | |
| `xir.embed_all` | `embed_all` is `specs.embed_all`: each body embedded, in order | proved: `embed_all` | `xir.embed` |
| `xir.erase` | `erase` is `specs.erase`: each statement as its Julia meaning, the other fields as they are | proved: `erase` | |
| `xir.erase_all` | `erase_all` is `specs.erase_all`: each body erased, in order | proved: `erase_all` | `xir.erase` |
| `xir.erase-embed` | `erase (embed c) ≡ c` for every `CodeInfo` | proved: `erase-embed` | |
| `xir.erase_all-embed_all` | `erase_all (embed_all bs) ≡ bs` for a program's method bodies | proved: `erase_all-embed_all` | `xir.erase-embed` |
| `xir.embed-erase` | on the Julia subset, `embed (erase x) ≡ x` with `x`'s facts dropped (`bare`), so `x` itself when it has none, and `embed`'s image is in it | proved: `embed-erase` | |
| `xir.facts-no-meaning` | a body's facts (#4054; the marks of #3912 among them) have no Julia meaning: `embed` makes none; `erase`, the Julia subset, statements by place and well-formedness don't read them | proved: `erase-facts` | |
| `xir.facts-table` | the facts are a table keyed by analysis: a result set is found (`fact-with`), `keep_only` drops what it doesn't keep (`fact-keep_only`), keeps the rest unchanged, and so keeps every fact sound for a soundness that doesn't read the facts (`keep_only-sound`) | proved: `keep_only-sound` | |
| `xir.facts-none` | `Facts::none` is the table with no result | proved: `none` | |
| `xir.stmt_at-embed` | statement `i` of `embed c` is `at_map julia` of `c`'s statement `i` | proved: `stmt_at-embed` | |
| `xir.stmt_at-embed-some` | from `julia_stmt_at c i ≡ some s`, statement `i` of `embed c` is `some (julia s)` | proved: `stmt_at-embed-some` | `xir.stmt_at-embed` |
| `xir.length-embed` | `embed c` has as many statements as `c` | proved: `length-embed` | |
| `xir.slotnames-embed` | `embed c`'s `slotnames` are `c`'s | proved: `slotnames-embed` | |
| `xir.nargs-embed` | `embed c`'s `nargs` is `c`'s | proved: `nargs-embed` | |
| `xir.isva-embed` | `embed c`'s `isva` is `c`'s | proved: `isva-embed` | |
| `xir.site-embed` | `embed c`'s `site` is `c`'s | proved: `site-embed` | |
| `xir.length-embed_all` | `embed_all` keeps the count of bodies | proved: `length-embed_all` | |
| `xir.embed_all-at` | body `b` of `embed_all cs` is `embed` of body `b` | proved: `embed_all-at` | |
| `xir.embed_all-append` | `embed_all (xs ++ ys) ≡ embed_all xs ++ embed_all ys` | proved: `embed_all-append` | |
| `xir.embed_all-julia_only` | every body of `embed_all cs` is in the Julia subset | proved: `embed_all-julia_only` | `xir.embed-erase` |
| `xir.embed-well_formed` | `embed` keeps `ir`'s well-formedness, both ways | proved: `embed-well_formed` | `xir.erase-embed` |
| `xir.positional` | `positional` is its spec: a body's arguments after its function's own slot (#3913) | proved: `positional` | |
| `xir.is_kw_body` | `is_kw_body` is its spec: arguments before the function's own slot, and no sorter | proved: `is_kw_body` | `xir.positional` |
| `xir.owns` | `owns` is its spec: whether a body is one of the methods that an owner names | proved: `owns` | `xir.positional`, `xir.is_kw_body` |
| `xir.notes_at` | `notes_at` is `specs.Notes.notes_at`: the notes whose owner the body is, in order (#3913) | proved: `notes_at` | `xir.owns` |
| `xir.notes_at-own` | a body has no note that it doesn't own | proved: `notes_at-own` | `xir.notes_at` |
| `xir.lacking-given` | a method given an argument doesn't have the notes of that argument's default value | proved: `lacking-given` | `xir.owns` |
| `xir.lacking-lacks` | a method that lacks an argument has them | proved: `lacking-lacks` | `xir.owns` |
| `xir.written-given` | the body as written has no note of a positional default value | proved: `written-given` | `xir.owns` |
| `xir.written-defaulting` | nor of a keyword's | proved: `written-defaulting` | `xir.owns` |
| `xir.noted` | `noted` is its spec: the code embedded, beside its own notes | proved: `noted` | `xir.embed`, `xir.notes_at` |
| `xir.noted_all` | `noted_all` is its spec: each body noted, in order | proved: `noted_all` | `xir.noted` |
| `xir.codes_of` | `codes_of` is its spec: the code of each, in order | proved: `codes_of` | |
| `xir.erase_noted` | `erase_noted` is its spec: the code erased, the notes dropped | proved: `erase_noted` | `xir.erase` |
| `xir.erase_noted_all` | `erase_noted_all` is its spec: each by `erase_noted`, in order | proved: `erase_noted_all` | `xir.erase_noted` |
| `xir.erase-noted` | notes dropped, lowering's code is back, whatever they claim: `erase_noted (noted ns c) ≡ c` | proved: `erase_noted-noted` | `xir.erase-embed` |
| `xir.erase-noted_all` | the same on a statement's bodies | proved: `erase_noted_all-noted_all` | `xir.erase-noted` |
| `xir.codes-noted` | the code beside the notes is `embed_all`'s, so a run gets what it gets without notes | proved: `codes_of-noted_all` | `xir.noted_all` |
| `xir.round-trip` | on lowering's output (the run corpus and generated programs), `erase(embed(c))` gives `c` back and `well_formed`'s verdict | checked: `the_run_corpus_round_trips`, `generated_programs_round_trip` | `xir.embed`, `xir.erase` |
| `xir.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a test); a caller's proof uses both | proved: `marks` | |
