# Indexes for the RFC 02 definition

Run `nice -n 19 ./check.sh --all` here to check all the AnTT proofs
and the [borrowed Rattle library](borrowed/README.md) from source.
Set `EVAL_WORK` to an existing scratch directory for the compiler
outputs. The command uses the sibling definition and choosing sources,
the project AnTT toolchain and a built Rattle checkout beside the main
repo. Set `RATTLE` to the checkout and `ANTT` to the checker executable
if they are elsewhere. No build server is needed.

Run `nice -n 19 ./check.sh` for the engine-independent AnTT library
alone. It creates temporary project files and checks with `--no-cache`.
The separate timing command is `nice -n 19 ./borrowed/bench.sh`.

* `Trie` stores values under lists of natural numbers. Paths contain
  binary digits and explicit number boundaries. No upper limit on a
  number or assumption about the validity of text is needed.
* `Slots` indexes a list by position. `lookup` and `lookup1` recover
  `Lists.nth` and `Lists.at1`. An out-of-range read gives `none`.
* `Buckets` groups entries by key with their original positions.
  `prefix` and `suffix` split one bucket at a world, even a world beyond
  the end. Reading a bucket takes work proportional to its history
  after the trie walk. Insertion touches a path and prepends one row.

These are functions on plain data. They do not describe physical storage.

[Search inventory](SEARCHES.md) lists each key, range, tie rule and
corresponding lemma. `Local` supplies indexes for immutable inner lists.
`Cases` exercises duplicate definitions, world changes and cache hits.

## Maintaining the index

Build `Catalog.build D` once. For `Verbs.more ts ms es D`, keep the result
of `Catalog.insert ts ms es t` on the previous index `t`.
`Catalog.update` gives equality of the data, including all keys and
positions. It handles duplicate and missing entries. The order in a
batch matters. A declaration in Core can fill a reserved vacant slot.
All other declarations append. The same operations on just the type
table cover provisional declarations during type definition.

Keep the underlying definitions for the judge. Given the index for
those definitions, call `Dispatch.lookup t D w ts`. The list `ts`
includes the function. `Dispatch.lookup_eq` gives `Choice.ours.choose`
at every world. It uses the definition's fitting and specificity rules
and the pruning theorem from [choosing](../choosing/README.md).

* The general path reads the method edit log and the removals visible at
  `w`. A named function that passes `eligible` can instead use the merge
  of its own methods with shared methods. A signature enters a private
  bucket only for a tuple headed by a named type other than Function,
  Any and Tuple. The split is independent of declarations. The guard
  tests the current hierarchy, so a new parent needs no rebucketing.
* Search views in `Search` are `full`, `visible` and `later`. Their
  witnesses are `whole`, `prefix` and `suffix`. For example,
  `Names.resolve (Names.world t w) depth m x` follows imports and uses.
  `Names.resolved` with `Search.prefix D.events w` gives the answer of
  `Globals.resolve depth (upto w D.events) m x`.
* `Types` uses the entire log for late definitions. `Methods` treats
  reflection, selection by position, replacement and enumeration
  separately. Each has its own visibility and ordering rules.

## The last choice

Start with `Cache.start D`. Use `Cache.request D t k` to return a table
holding the new entry. `Cache.answer t.index D t.last k` is the choice.
On a hit the saved answer is returned directly. The key contains the
effective world and the **entire** list of lookup types. Equality is
structural, including free-variable bounds. A hash alone, or Julia's
`same_ty`, cannot stand in for it.

`Cache.define ts ms es t` updates both parts of the table. It drops the
entry on any type declaration, any `sets_super`, or if the saved world
exceeded the old log length. Otherwise an append cannot change what
the old prefix and hierarchy say. Asking in a new world is still a miss.
`initial`, `requested` and `defined` establish and maintain `Ready`.
`hit` gives equality of the entire `Choice`, including static parameters,
ambiguity, no method and a reason the judge could not decide.

Use a separate table for each independent history. On rollback, restore
the corresponding table or start again. These proofs concern the
definition's judge. The cache stores no heap reads, generated code,
postprocessing of static parameters, exceptions or call effects.
