# RFC 03: Stable handles for a moving heap

```julia
mutable struct Cell
    x::Int
end
a = Cell(1)
b = Cell(1)
p = a
println(a === b)                       # false
p.x = 7
println(a.x, " ", b.x)                 # 7 1
println(typeof((a,)) === typeof((b,))) # true
```

The two calls need different objects. The two names `p` and `a` need the same object,
wherever it moves. The last line needs one answer about a type. It says nothing about
how many copies of the integer 1 the evaluator keeps.

> **Second version for [#945].** Use lenses to work on parts of the state. Keep interning
> call types in the definition of a run. A collector can reuse storage under both decisions.
> This replaces the [first draft][old].

## Where this starts

- **Already built.** [Process] holds a store, a trace and the current module. The store
  has cells, definitions and a world age. A [reference] to a mutable instance carries a
  handle. The machine remembers pending requests. [Machine and recursion][agree] agree
  under the same binding, down to the process and the binding's state. There are already
  [lenses] and a [frame rule][frame] for running a small action on a large state.
- **Overtaken.** The first draft gave the next index to the next object. [#3571] and
  #3608 put allocation across the [binding boundary][allocation]. The binding answers a
  request naming the declaration and size (currently zero for a new struct). The binding
  chooses the handle and advances its counter. Eval owns the contents. Comparing
  only output and the ending misses those requests. Retire the M8 timetable.
- **Still right.** The logical heap is a finite map from handles to cells.
  Its domain grows. Updates change contents. Only the implementation collects.
  Keep the type store separate. Every physical representation must justify its reads
  and writes. Weak references and finalizers, which can reveal collection, stay out.

**Publication after [#3669].** Assume fresh handles can arrive out of order, `slot_of`
finds their rows, and `Alike` permits a permutation of handles. At the drafting base
`4d1a44a235`, [grant] requires the heap's end, and [Interaction] renames only versions.
If the landing keeps consecutive grants, specialize admission to the next logical index
and use identity lookup until slots can move. If it omits renaming, keep handles equal
and prove the simulation below before the first pass that renames them. A different
index must satisfy the same heap laws. Freshness alone cannot justify the law for
different starting counters. See the integer example below.

## Focus on the part that changes

A lens gives a field's reader, setter and three laws. Reading after setting gives the
new value. Writing back what was read does nothing. The last write wins. Compose lenses
from machine to process to store to heap. **Focus on the whole heap**, including its
index. A handle can be absent, so looking one up returns an option.

Write setters by record update. Run an action on its part with `zoom`. Once we show that
replacing the heap keeps the world age, `keeps-zoom` gives that fact for every heap
action. Use the joint focus on definitions and heap when [checking a field assignment][field]
can grow the type store. Give a pure builtin only the inputs it reads.

Keep ordinary functions and named lemmas beside the definitions. Clients use the laws
below. Only the implementation proof needs to unfold the layout. Leave the equations
readable. This needs no project-wide opacity rule, new evaluator parameter or conversion
of `Matches` and `Agree` to records.

**Alternative tried.** Package the operations and law in a record. In AnTT both clients
installed an absent key, wrote it, then read any key and preserved an unrelated world.
With an existing focus the lens client took 11 lines against 13 for the record.
Adding a second layout that fills holes cost 12 implementation lines for either,
then 2 client lines against 4. Changing the heap type as well cost the lens 3 more
lines once. A new focus costs 7. Counts include proofs and exclude blank lines,
imports and comments. Choose the lens because the field and frame proof already
exist. Use a local record if several clients repeatedly pass the same operations and
proofs together.

## What the heap promises

Give [the heap section of the spec][spec] these clauses in [#3687]'s documentation change.

1. **Admit.** Check the 2³²-cell limit against the number issued before asking.
   A sweep cannot reopen capacity. Ask once. Check width before narrowing to 32 bits.
   Refuse a duplicate, oversized handle or wrong reply. Install only a fresh grant.
   Failure preserves the heap. The binding may still advance. Keep the checks
   even for a trusted binding ([RFC 01][one]).
   An out-of-memory reply gives R4832. The plan in #3601 makes it a catchable
   `OutOfMemoryError`. Host limits stay outside Julia handlers ([RFC 12][twelve]).
2. **Read and update.** In a well-formed state each reachable reference names a cell
   of the right layout. Check the target before writing. Installation and update give
   new contents at that handle and the old lookup elsewhere. Preserve unrelated state.
   Route field access, [pointer loads][pointer], integer resolution and [write-back][writes]
   through the same lookup. A foreign write names a buffer by position in the request.
   The buffer names the cell by handle. A body with the `footprint` effect writes
   only to cells granted to it. [Heap length][effects] measures the logical domain.
   It cannot tell which cells those are.
3. **Collect.** Keep the logical map exactly. Physical keys are unique and belong to
   that map. `slot_of h` finds exactly the row tagged `h`, if any. Retained cells agree
   with the map. Prove each condition as a separate lemma. A ghost copy
   in every state would still need these proofs.

**Remember what was issued.** Issue 41 and 7, then keep only 7. Do the same with 42
and 7. Same live rows and same count. Only the second run may accept 41 next.
An exact duplicate check needs this distinction after collection. Keep the issued set
for arbitrary grants. For consecutive grants from zero a high-water mark suffices.
Carry the binding's state across statements. Restarting at the live count can repeat
a handle. Recycling a row saves cell storage. Identity metadata may still grow.

## Where collection is safe

Start between [machine turns][two]. Include code constants, globals, definitions,
frames, handlers, exceptions, tasks, pending requests, the last result and outside
values that can come back. Follow fields, tuples, captures and backing memory.
Give arrays and memory separate identities. Growth can leave old memory live through
another reference. Include closures now. When lowering introduces a shared box,
both source and lowered execution must allocate it in the same order. Keep the
[tree evaluators][trees] plain.

Require marks to include the roots and be closed under references. Check both
conditions and keep everything on failure. Prove safety. Test reclamation, including
unreachable cycles. In a one-field model this check preserved every finite walk from
a root even with zero marking rounds. New roots and writes may use retained objects
and fresh grants. A later check cannot restore a previously discarded object.

**Future inputs matter.** A binding can return a reference. Preserve refusals and
missing lookups for malformed inputs too. Even without a prior
address request, the [counting binding][digits] after granting 0 resolves the integer
4294967296 to that cell. Prove that future inputs can name only retained or fresh
objects. Pin every possible target otherwise. This can disable reclamation for a
whole run.

## Retain the call type

Keep [dispatch][apply] and its probe on the same rule. Intern the callee and argument
lookup types and their tuple in the definitions' store. Retain the extension even
when dispatch fails. Leave the exceptions for open calls in place.
[Interning] reuses the index of an equal node. Scope the [cache] to its store, method
table and world. An [XIR mark][reading] can store the call type index too. Eval repeats
[that lookup][recheck] at the frame's world. Preserve or translate the index when
carrying a proof to a different store.

Never merge mutable handles because their fields compare equal.
Sharing immutable contents behind distinct handles is optional. On a write, redirect
only the changed handle.

**Alternative tried.** Search in a temporary extension and discard it. In a table for
one function, one world and one already named argument type per call, saving the answer
under the argument type worked. The same install, write and read law took 8 lines
against 58 for persistent tuple indices. Both needed 2 lines per layout. The persistent
proof also separates indices and handles stale rows. If search sees only the tuple
node, the two tables give identical method indices on every finite call sequence.
Their later probes agree too. Their stores can differ.

Now start with a function and two argument types at indices 0, 1 and 2. In separate
extensions `Tuple(0,1)` and `Tuple(0,2)` both get 3. Sharing a cache across them lets the
[tag test][tag] accept one answer for the other. Even child indices collide when the
children are temporary tuple types. Retention gives 3 and 4. Today's implementation
scans on lookup, stores each new shape and clears the cache on growth. Reconsider
retention when a structural key or private cache also accounts for saved lookups,
escaping static parameters, errors and later store reads, and a measured saving pays
for that proof.

## Which runs must agree

Collection leaves **every exchange** and the ending alone. It never cancels an
allocation. Prove `Equivalent` by showing `Alike` under each common binding. Match
requests and replies in order, including refusals. To compare *different* starts,
relate initial states, replies and admission outcomes at each step. Extend an injective
correspondence on handles at grants. Map references and pointers inside values,
requests, replies, events and endings. Keep offsets, ordinary numbers and bytes exact.
World renaming preserves order.

For grants alone, equally long free blocks within range always match. Reflect the first
block of handles, then reflect the union of both blocks. This permutation fixes all
other names. But start at 0 and 1, grant once each, then resolve 8589934592.
One reply says unmapped. The other points to 1. Even [renaming address digits][casts]
cannot change the kind of reply. Counting also runs out at the last machine word.
Require corresponding replies or exclude those requests. This adds no hidden history
to integers and assumes no injective [object hash][fidelity].

A pass deleting an allocation needs [the directed pass relation][passes]. Its first
scope uses counting bindings with handle-independent answers, excludes address
observations and added cells, and compares completed inputs outside limits and
refusals. Map output handles and versions into the input by strictly increasing maps.
Filter only permitted dropped grants. Keep the other exchanges and ending.
For the proposed extension, check successful grants on the runs concerned, preserve
progress through cuts and relate the process left for later code. Even without
deleting a cell, skipping the first A in A, B, A can reverse the order of two call
types. Use a separate injection for types. [Erasing XIR][xir] drops marks and cannot prove this.

## Steps that stand alone

1. Put the three heap laws beside the store. Check a sparse grant, a duplicate,
   a failed grant and a write through an alias on both drivers.
2. Prove the restricted different-starts result. Keep resolution and exhaustion as
   tests of its premises. Apply the type map to a pass that drops no cells.
3. Add a hole-reusing representation with all cells retained. Enable a sweep at
   one turn boundary with a proved root set and conservative fallback. Check a
   saved closure, a pending buffer and a cycle before enabling another boundary.

[old]: https://github.com/crutcher/verne/blob/4d1a44a2358ffd6cf3ae8c84eb312f7bc636ab08/docs/frontier/rfcs/03-heap-and-state-interfaces.md
[#945]: https://github.com/crutcher/verne/issues/945
[#3571]: https://github.com/crutcher/verne/pull/3571
[#3669]: https://github.com/crutcher/verne/issues/3669
[#3687]: https://github.com/crutcher/verne/issues/3687
[passes]: https://github.com/crutcher/verne/issues/3687#issuecomment-8236441764
[one]: https://github.com/crutcher/verne/blob/7b380e29d424528d218ed5a30f2674e9ee5f3d28/docs/frontier/rfcs/01-honest-outcomes.md
[two]: https://github.com/crutcher/verne/blob/48e2559e36631a4f37774eb0eab22732faec5f48/docs/frontier/rfcs/02-the-machine.md
[twelve]: https://github.com/crutcher/verne/blob/cfbda8fc5fb9f7299c81ada45899bc5859a0b835/docs/frontier/rfcs/12-limits-and-profiles.md
[spec]: ../../SPEC.md#heap-and-garbage-collection
[fidelity]: ../../design/fidelity.md
[allocation]: ../../../adr/0010-foreign-call-environment/0004-allocation.md
[casts]: ../../../adr/0010-foreign-call-environment/0007-pointer-model.md
[trees]: ../../../adr/0011-plain-tree-evaluators/README.md
[frame]: ../../../crates/rattle/facts/lemmas/Lens.antt
[reference]: ../../../crates/verne/base/specs/Lib.antt
[tag]: ../../../crates/verne/dispatch/specs/Lib.antt
[agree]: ../../../crates/verne/eval/lemmas/Agree.antt
[lenses]: ../../../crates/verne/eval/lemmas/Store.antt
[writes]: ../../../crates/verne/eval/lemmas/WriteBack.antt
[apply]: ../../../crates/verne/eval/specs/EvalIr.antt
[grant]: https://github.com/crutcher/verne/blob/4d1a44a2358ffd6cf3ae8c84eb312f7bc636ab08/crates/verne/eval/specs/EvalIr.antt#L1373-L1399
[digits]: ../../../crates/verne/eval/specs/Foreign.antt
[Interaction]: https://github.com/crutcher/verne/blob/4d1a44a2358ffd6cf3ae8c84eb312f7bc636ab08/crates/verne/eval/specs/Interaction.antt#L130-L161
[pointer]: ../../../crates/verne/eval/specs/PointerCells.antt
[Process]: ../../../crates/verne/eval/specs/Process.antt
[field]: ../../../crates/verne/eval/specs/Reflect.antt
[cache]: ../../../crates/verne/eval/src/eval_ir.rt
[Interning]: ../../../crates/verne/types/specs/Lib.antt
[xir]: https://github.com/crutcher/verne/blob/80b2dae79a99c6ccf371aeedbd26d1329f88a992/crates/verne/xir/specs/Lib.antt#L129-L143
[reading]: https://github.com/crutcher/verne/blob/80b2dae79a99c6ccf371aeedbd26d1329f88a992/crates/verne/xir/specs/Lib.antt#L60-L66
[recheck]: https://github.com/crutcher/verne/blob/80b2dae79a99c6ccf371aeedbd26d1329f88a992/crates/verne/eval/specs/Marks.antt#L78-L89
[effects]: https://github.com/crutcher/verne/blob/80b2dae79a99c6ccf371aeedbd26d1329f88a992/crates/verne/eval/specs/Effects.antt#L7-L12
