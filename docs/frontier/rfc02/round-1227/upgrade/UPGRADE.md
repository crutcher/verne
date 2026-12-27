# Protect the calls that worked

[upgrade.ts](upgrade.ts) takes two library tables and a pattern. It asks
whether every previously successful call in that pattern keeps its
method, even when a client adds types and methods. It returns a concrete
counterexample for each failed obligation. It reads no client source.
The earlier [pattern experiment](README.md) compares two worlds without
changing the client methods and requires a settled answer even on errors.

## Reproduce

From this directory run `nice -n 19 ./replay.sh`. The script runs the
AnTT project, the small enumeration, Julia examples and source counts.
It compares the new Printf capture byte for byte with the three saved
tables. The project mounts are those in [antt.sh](antt.sh). Set
`EVAL_WORK` to an existing scratch directory. Use the pinned AnTT
binary, a sibling Rattle checkout, Bun, ripgrep and 64-bit Julia
1.14.0-rc2. Override paths with `ANTT`, `RATTLE` and `JULIA`.
Only [survey.ts](survey.ts) needs older Julia installations, as source
trees under `JULIA_INSTALLS` (default `$HOME/.local/opt`).
Each component can run separately. See [replay.sh](replay.sh).

## Input

Use one generic, one arity and ordinary nominal types. Let `x ≤ s` mean
that in every slot the call type is the formal type or a descendant.
The same order compares signatures. Assume strict inclusion decides
specificity between different hits. Each call has a fixed tuple of
concrete types. A method wins exactly when it applies and lies below
every applicable signature. The owner of a method has no tie privilege.

```ts
import { check } from "./upgrade"
const tree = [{ name: "Integer", parent: "Any", open: true }]
const old = [
  { id: "left", sig: ["Integer", "Any"] },
  { id: "right", sig: ["Any", "Integer"] }
]
const edit = { id: "both", sig: ["Integer", "Integer"] }
const verdict = check(tree, old, [...old, edit], ["Any", "Any"])
```

List parents first. Any is implicit. An open name is abstract and admits
arbitrary new direct children. The others are concrete leaves. Type names
are unique atoms without commas or plus signs. The caller supplies the
tree, stable names and the identity of each method. A signature with a
different id counts as a removal followed by an insertion at the same
signature. All old and new names live in one aligned tree. No reparenting.
Each version has at most one row per signature. Clients may use any
signatures, including the library's type names, except a signature taken
by either version. The client table stays fixed.

A pattern is a tuple of upper bounds. The optional last parameter lists
subtrees to exclude in **any** argument. To protect legacy uses, exclude
the roots of the new type families. To protect users outside an owner's
concrete types, exclude those leaves. A client may still add a direct child of
any open name. A witness such as `+Integer` denotes a fresh concrete
child whose name neither library mentions.

## Why one call per edit suffices

Write A for the old table and B for the new. Consider an old winner W
at call x. If W belongs to A, it wins in A alone. If it belongs to the
client, it wins with just that single client method. Keep W and remove
the other client methods. Any reason for losing W in B remains. W is
either gone, replaced, or no longer below some hit in B. The converse
follows by adding the other client rows back. W already beat those rows.
This is [Upgrade.exact](src/Upgrade.antt#L83).

For each edited signature R intersect the pattern with R by choosing
the narrower bound per slot. Incomparable bounds or an excluded slot
mean there is nothing to check. Replace each open bound by a fresh
direct child. Call the resulting tuple Q. An old row matches Q exactly
when it covers the entire overlap. Compute M, the intersection of
these old hits. Take each slot's narrowest formal, or Any if none.
All formals there lie on one ancestor chain. Thus Q ≤ M, and any old
winner at any call in the overlap is below M.

* **Removed or replaced R.** Reject if M = R. R wins at Q without a
  client. Otherwise some old hit at Q prevents R from winning anywhere
  in the overlap. This also explains why every removal is dangerous
  for the unrestricted pattern with no exclusions.
* **Inserted R.** Pass if M ≤ R. Every old winner is then below R, and
  equality with R is excluded by the signature rule. Otherwise, if
  M belongs to A, it wins at Q. If M is free, add it as the sole client
  method. Either way it loses at Q. For a single insertion M cannot be
  reserved by any other new row. With the unrestricted pattern, R ≤ M
  as well, so this test is just M = R.

A change in identity at an existing signature needs only the removal
check. The same constraints on winners remain. These arguments use the
conditions in [Corner](src/Corner.antt#L34). Its `one` gives both
directions for one insertion with a representative call. A disjoint
insertion needs no representative. For all calls,
[`reconstruct`](src/Corner.antt#L108) and
[`representative`](src/Product.antt#L70) connect the direct child
argument to equality with the proposed signature.

### When another new row reserves M

At Q the possible old winners are exactly the signatures V with
`Q ≤ V ≤ M` except signatures in B but absent from A. Such a V either
wins alone or is a legal singleton client. Reject if any eligible V
fails `V ≤ R`. There is no need to enumerate the product.

Index each chain from Q at zero up to Any. Let m and r be the index
vectors of M and R. The number of offending tuples before excluding
reserved signatures is

```text
product_i (m[i] + 1) - product_i (min(m[i], r[i]) + 1)
```

The second box contains exactly the tuples below R. Count signatures
in B but absent from A in the difference. The check passes if they
fill it. Otherwise [outside](upgrade.ts#L17) partitions the difference
by the first offending slot. It tries at most one more tuple than the
number of reserved signatures before it finds a free witness. The
integer products use BigInt.

Why can a deeper call never expose another break? Take its losing
winner W. Move each slot of W to Q's type unless it already covers
Q's type there. This stays below M. In a slot violating R, W is a
strict ancestor of R since both fit the deeper call. That slot stays
unchanged. Every moved slot uses a fresh name, since a concrete bound
allows no different call type. The resulting tuple is either W or free
of all library collisions. [Product.project](src/Product.antt#L48)
formalizes this step using single inheritance, decidable membership
and the freshness condition. [Corner.sound](src/Corner.antt#L43)
uses the projection. Its `removal` and `addition` give the reverse
obligations. The counting code and construction of the tree from names
are outside those proofs.

For example, add both `f(::L)` and `f(::Any)` to an empty function,
with L a concrete direct child of Any. A legal client could never
have served L. The batch passes. The addition of L on its own fails
because a client could supply Any. With another unrestricted slot a
client could supply `(Any,+Any)` despite a reserved `(Any,Any)`.

## The boundary with the definition

[Selection.Models](src/Selection.antt#L52) relates each real candidate
list to an abstract table at a call. Require no fit doubt, exactly the
predicted hits, a tag giving each answer (event number and statics),
and agreement of every ordered pair with the abstract order, counting
self as a pass. The proof follows the actual winner scan. Antisymmetry
gives the required winner. [preserve](src/Selection.antt#L158) uses
literal tag equality on retained and client rows. Align events in one
history or supply that equality. The rule does not infer identities
from line numbers. [Repair](src/Repair.antt#L55) instantiates the
order theorem and checks the adapter for a concrete client and call.

If edited rows miss, [Outside](src/Outside.antt#L81) can bypass the order
model entirely. Use one event log and two world cutoffs. Each event whose
skip decision differs must have a definite fit miss. Then even the exact
list of candidates and the first doubt agree. This permits arbitrary
unchanged client signatures. Equal refusals give no successful dispatch
certificate. In particular an arbitrarily long parent walk may exhaust
the definition's budget. A tool must prove the misses, restrict the
domain, or return unknown.

## Ways the promise can fail

* Protecting errors too would reject the intersection example. Its
  intended effect is to make an ambiguous call work.
* A fixed set of leaves can hide a break. With just one existing child
  L of an abstract X, old rows L and Any hide an insertion X until
  another child appears. Conversely, in a sealed hierarchy with only
  L the fresh witness is illegal. Openness matters for necessity.
* If a client may define the new signature itself, an overwrite can
  take its call. If a type changes parent, even unchanged rows can
  change their matches. If the client loses a row, even an unchanged
  library can give the client a different answer.
* An abstract type owned by the library can match a concrete client
  type. A trailing `Vararg{Owned}` can match zero arguments. A union
  with an unowned arm may match through that arm. Ownership works as
  an exclusion only when a required argument must be in the family.
* [order.jl](order.jl) uses two unions. Even on the protected type Int8,
  having an old hit narrower than the addition cannot justify the test
  when the client can beat that hit without beating the addition.
  In the rc1 source, `src/gf.c` lines 2583–2604 and 3776–3785 are
  places to investigate. A covering method more specific than the
  addition can suppress invalidation there. The script uses rc2.
  It does not diagnose which runtime path was taken.
* Running the same method can call a different method inside it.
  See [the captured output](PRINTED.tsv). A test of dispatch
  cannot certify values, effects, exceptions or termination.

## Sampling limits

[verify.ts](verify.ts) enumerates all subsets of four binary library
signatures over Any and L, with L a concrete direct child of Any.
It compares ordered table pairs on four patterns. Clients range over
all legal subsets of nine signatures including a fresh sibling of L.
It tests all protected concrete pairs in that tree and replays every
returned witness. The checks with more names are separate examples.

[survey.ts](survey.ts) reads five installed stdlib trees in release
order. Use `nice -n 19 bun survey.ts --list` for file and line per
difference. It scans column-zero `Base.name(` and `function Base.name(`
in package `src` files. Only single-line heads with simple positional
names or bare type annotations enter the differences. Untyped arguments
count as Any. Keys are package, function and ordered argument names.
Repeated keys collapse. A local match needs a same-package struct
declaration by spelling, including mutable, parametric and simple
`@kwdef` declarations. The plain subset excludes type parameters.
Exclusive means that the other snapshot lacks that struct key.
For a removal, look in the earlier snapshot for the local match.

This filter can miss macros, unqualified methods and complex signatures.
It can count examples in strings, conflate modules, miss aliases and
treat a syntax change as an edit. A group includes only the changed
keys the filter sees. It cannot establish dispatch, nominality,
ownership, freshness or the safety of a whole release.

## The three exception additions

[exceptions.jl](exceptions.jl) loads today's definitions of the types
named by the three added `Base.showerror` heads in the sample. It
uses [showerror.jl](showerror.jl) to capture the Printf experiment,
then scans the table again after loading the additional libraries.
The extra temporary TSV contains the second type, its parent and a
flag marking the three targets. [verify.ts](verify.ts#L128) takes one
target row out of the binary projection at a time and checks putting
it back, including a client restricted to its own IO type.

For each actual argument tuple the Julia trial checks which captured
signatures apply. It copies just the relevant signatures onto a fresh
function with constant return tags. It tries each edit with and without
the client, with and without an early call. These are controlled
single additions using rc2 types. They do not reconstruct the old
releases or run the original method bodies. For each target, excluding
its type protects calls on all other exceptions in the nominal model.
Only when the type is truly new does that cover every legacy call.

For a prospective test, take the first ten simple added heads in survey
order on a new transition. Capture the complete affected tables in
separate processes on both releases. Align function, type and method
identities. Screen for a required package type and run the nominal
check wherever the whole table qualifies. Keep unsupported and failed
captures in the denominator. Test every witness on a fresh function,
then add an early call. For each pass try an external concrete argument
and an independently authored method crossing another slot. A genuine
break outside a guaranteed region is grounds to stop issuing that
certificate. If fewer than half the ten changes qualify even for the
outside-family promise, revisit how often the source survey transfers
to practice.
