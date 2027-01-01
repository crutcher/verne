# A step of Julia 1.14.0-rc2

This directory defines one step of a Julia program in AnTT. Julia code,
including Base, is part of the input. The rows in [the table](table.tsv)
describe the work below that code. A row can stop with a reason when it
cannot answer. See [the architecture](ARCHITECTURE.md), [the data](SHAPES.md)
and [the decisions](DECISIONS.md) for the scope of the model.

Set RATTLE to the Rattle checkout and ANTT to its checker. From this
directory, check the definition with the following command.

```sh
nice -n 19 ./check.sh check --no-cache -j 1 --process-memory 3GiB src
```

On 2027-01-01 it admitted 8,463 declarations in 83 modules. This also writes
`antt-project.json`, which other folders here need and git ignores.

To run a few functions of your own and compare them with Julia, see
[the first example](../README.md#a-first-example). For many programs follow
[the evaluator instructions](../evaluator/README.md).
Use Julia 1.14.0-rc2 with `-O1 --startup-file=no --threads=1 -C x86-64`
for both the input image and the independent reference. For type printing,
export again with UNTIL_UNWRITTEN unset. Set PATIENCE and MOVES to 5000000
when using the yardstick. Several type displays can still exceed that limit.

The definition was written from rc1 and answers as rc2. All of rc2's changes to
the C files that it copies were read on 1 January 2027. Three of them matter here:
`_import` takes a sixth argument, an import can form a cycle, and a field that
may be empty has a layout of its own only if its type can't turn into `Union{}`.
Line numbers of C files in the comments are still rc1's. The folders with proofs
about a fixed program keep the images that they made with rc1.

## Static parameters

Matching a method supplies a cell per static parameter. A full cell can
hold any value, even a TypeVar. For example, matching `Vector.body` against
`Type{Vector{T}}` binds T to `Vector.var`. Matching 1 against `Union{T,Int}`
leaves T unset. Dispatch carries those cells to the frame in binder order.
Only an empty cell makes `@isdefined` false and a read raise UndefVarError.
See `bound_static` and `unset_static` in Step and the
[examples](tools/programs/static-binding).

Julia's match data uses a simple vector for a missing parameter, possibly
with constraints. The comparison tools share the exporter's interpretation
of that marker. A bare TypeVar is a value. Generated code that would need
a missing parameter stops before running the generator. Reflection has
its own checks. For instance, `Matching.concrete_matches` needs a unique
closed substitution to report the parameters of a method. It stops for
both a missing parameter and a parameter bound to a bare TypeVar.

Instantiating a type can also make a new TypeVar. For
`struct Duo{T,S<:T} end`, two evaluations of `Duo{Int}` produce equal
types with distinct variables. Each body refers to its own variable.
`TypeRows` allocates when substitution changes a bound. `Fields` checks
that the target of `new` is concrete, including a closure type with a
static parameter. A closure can still store a TypeVar as an ordinary field.

## Shared type variables

A bound can occur both at the binder and through every use of its
variable. During discovery [type_names](tools/export.jl) visits both
bounds once per variable identity per walk. Each caller asks whether a
name occurs or inserts it into a set. Visiting a shared node twice gives
the same contributions, since the edges and the old names are fixed
during that walk. The set does not survive to the next statement.

The trace still records every observation. Two equal types can have
different binders and the last insertion selects the representative.
In particular, all calls of a user's `show` still run, even calls made
only to measure column widths. [Tests](tools/test_type_names.jl)
cover shared and distinct variables, the representative and the
dispatch keys for common arities. The visited set uses the methods
from before setup. A program can otherwise count even a private
membership test by adding a method to `in`.

For a plain invariant family with one unrestricted parameter,
`F{X} where X>:L` is included in `F{Y} where Y>:R` exactly when
`R <: L`. Take `X=L` for necessity and apply transitivity for
sufficiency. The [explicit subtype query](src/TypeRows.antt) uses this
rule only for closed bounds on the same constructor,
excluding tuples. This avoids repeated comparisons of nested shared
bounds. Method lookup keeps its original test.
See the [quantified examples](tools/programs/quantified).

## Type printing

Base searches the modules of a type for aliases. The exporter saves the
public part of each module it sees reflected, in binding order, including
export and deprecation flags. These are inputs to the run. A directory
does not supply the values of globals. Those still need ordinary bindings.
The raw binding partition row still uses the older sparse export facts.
It does not reconstruct every partition flag.

For scripts with no setup packages, set `INDEX_ALIASES=1` to shorten
discovery. In rc1, two loops in `base/show.jl` (693 and 914) visit every
public Base name whenever they look for a type alias. The exporter runs
their common first tests once, before the script. Of 1,255 names, 31
survive in a clean process. They are defined, constant, nondeprecated
types without free variables, for which Base may print an alias.
Their original order matters.

In just these two loops, [the exporter](tools/toy.jl) changes the
reference to `unsorted_names` to [a prelude function](prelude/Prelude.jl).
For Base this reads a new image event, `alias_directory`, into a fresh
vector. For other modules it makes the original call. No other caller
sees a shorter list. The loops still run all their tests on each
remaining name, including subtyping, intersection and ranking. The
image can omit code and bindings reached only for rejected names.
It gains the prelude method and the ordered names. Step counts, method
numbers and allocation histories can therefore change.

This trusts the exporter to capture the complete list in a clean rc1
world and to skip only effect-free tests and iteration. It is specific
to those two method bodies. A program can change even the effect of
visiting a rejected name. [Directory](src/Directory.antt) checks the
events after the list before using it. It allows bindings in Main and
the creation of new functions and closures. When this index is used the
exporter records the initial type count in the inventory immediately
after the directory. An empty inventory certifies no method families.
Older images without that count refuse every method addition.

After a method addition the search can still use the directory if the
first slot in the signature, the callee, names a nonabstract declaration
created since export with direct parent `Function`. A captured value can
introduce a `where` in this slot. Instantiating that binder cannot change
which declaration the slot names. The skipped tests and iteration call
functions that already existed at export. None can have that new type.
A method of an old function is allowed if one of its arguments has to be of
a type that was made since, as in `Base.size(a::MyArray)`. The skipped calls
have only Julia's own modules, symbols and types as arguments. `Type{<:MyArray}`
also holds `Union{}`, which Base has a name for. So such a slot counts only if
the function isn't one of the three that the searches call with a type.
Removals and other changes to an old function still invalidate the directory
(`stale`, `old_callee`). This argument assumes the recorded count and
the skipped calls are accurate. It does not establish that the exporter
found every alias.

Leave the option unset to keep the full scan.
[Examples](tools/programs/alias-search) include a method that
prints a line while Base considers an unrelated type.

## Primitive identities

An identity table visits entries in slot order. Its keys can all
be present and still print in a different order if their identity
numbers differ. For a 64-bit rc1 build, set `NATIVE_IDS=1` on export
to use its numbers for Bool, Char, the signed and unsigned 8 to 64
bit integers and Float16, Float32 and Float64. This applies to
`objectid` on these values whether or not a table uses them.

The image supplies one width and one trusted type number per type,
obtained as `sizeof(T)` and `objectid(T)`. [Hash](src/Hash.antt) mixes
the raw bits of the actual argument with that number, following
`bits_hash` and `immut_id_` in rc1's `src/builtins.c`. The image needs
no list of keys or positions. [Two tests](tools/programs/primitive-ids)
exercise the mix and iteration. Other types and images without these
numbers keep the usual [identity rule](DECISIONS.md). In particular
this leaves the identities of type objects themselves unchanged.

## Files, and the lowerer

A program that opens, reads, writes or examines a file asks the outside, and
so does one that has the body of a generated method lowered. The task waits
in a form of `Pending` (see [State](src/State.antt)), and the answer
finishes that one operation. [Host](src/Host.antt) is a small outside for the
comparisons: a clean folder in memory, and the answers of Julia's lowerer that
the exporter recorded with the image. It isn't part of what Julia means. What
it can't answer it refuses, and the run stops.

A script can define a function with `@generated`. Its generator is
JuliaLowering, which packs the line numbers of what it makes into a String
([Codelocs](src/Codelocs.antt)).

A module's edition is the outside's too. The exporter records it for each
module whose edition the program asked for. A module that isn't recorded has no
edition here, and the run stops.

Whether a module belongs to Julia's image is asked when a generated method is
lowered. The image's events end at its inventory, and a module made by a later
one isn't Julia's own.

`Base.JLOptions()` is what Julia was started with. [Options](src/Options.antt)
says it for the command line of the reference: `-O1 --startup-file=no
--threads=1 -C x86-64` and a file. [A script](tools/options.jl) writes that table
from Julia's own answer. With another command line a program can see something
else, and this definition doesn't say what. Fields that point to a text, such as
the path of Julia's image, aren't null, and reading the text stops.

Julia's `IOStream` has a buffer, and the definition doesn't have it yet. So
the host gives a stream that writes the file for itself. Until it's closed,
no other stream can open the file, nobody can remove it, and after the first
write nobody can ask for its size: the run stops.

A stream needs a number from 3 on. If a file doesn't open, the reason isn't
defined. The time of a file has to be a whole number of seconds. The host's
machine is its own: the user is root, the umask is 022, and the clock stands
still. The comparisons give Julia the same umask. A program that prints a
file's owner, inode, device or time says something else on each machine.

## Regular expressions

[PCRE](src/PCRE.antt) has the rows for PCRE2, and the modules `Regex…` the
parser and the matcher. A pattern is a text with its options. It is parsed at
each use, so an image needs no compiled code of PCRE2. The rest is Base's own
code.

Defined are literals, classes, `\d \w \s` and their negations, anchors,
groups, names, alternatives, greedy, lazy and possessive repeats, lookahead,
lookbehind of one fixed width, a condition on a named group, and the options
`i m s x`, in a pattern too, and Julia's `a`. Everything else stops with its
reason: backreferences, atomic groups, `\p`, `\Q`, octal numbers, POSIX
classes, verbs, recursion, and the options with which `startswith` and an
empty match in `eachmatch` search. So does a pattern that PCRE2 refuses, since
its messages aren't defined, and a long search that PCRE2's stack of 1 MiB may
not suffice for.

One difference is on purpose, see [DECISIONS](DECISIONS.md):
`occursin(r"a+(?:b)?+a", "aa")` is true here and false in Julia.

The character tables are those of Unicode 17, as in Julia 1.14.0-rc1 and rc2.
`bun tools/regex_tables.ts --check` compares them with their source, and
`julia tools/regex_tables.jl` asks the running Julia about each character and
each pair without case. Both release candidates give all the same answers.

## What an image leaves out

An image says which modules a program's own modules use. It leaves out three
things of rc1's state: what `Main` uses while the program has no module of its
own, the flags of a binding, and most names of the modules that aren't the
program's. A run that asks for such a name stops and says so. Nothing notices
that a program asks for one of the other two.

* [Directory](src/Directory.antt) answers export queries and the default
  name query. In Main, the clean lowerer supplies the binding order. The
  image marks the names visible before the script. A reserved slot by
  itself never makes a new binding visible. Public declarations in Main
  set mutable flags without advancing the world. Older worlds observe the
  flag too. Declaring an export still stops the run.
  A missing directory, uncertain imports or other combinations of flags can
  stop the run. Nonzero `_using` flags stop because a reexport can change
  the order.
* [FreeVars](src/FreeVars.antt) lists occurrences with their bounds.
  An unresolved TypeApp contributes one item.
  [Fields](src/Fields.antt) builds fresh vectors, including spare storage.
* [Intersect](src/Intersect.antt) uses the subtype search when it determines
  the parameters. It also handles several small cases for union aliases.
  It cannot compute arbitrary overlaps or infer all bounds. It declines
  nontrivial lower bounds, including ones nested in parameters (F69).
  For `jl_type_intersection` it specializes an open tuple tail to a
  known arity, then tries containment or disjointness from a leaf.
  For fixed tuples with `where` it can also substitute a concrete
  diagonal variable, pin an invariant parameter to a two-arm union,
  or intersect two `Type` slots with a common constructor. It checks
  the remaining arguments and reproduces rc1's binder choices. The
  union case can overestimate the overlap. These rules apply only
  to the direct query. Method search still needs static parameters.
* [Matching](src/Matching.antt) answers ordinary current-world queries.
  Concrete arguments use [the call search](src/Choice.antt). For a wider
  query the answer can include a partial overlap and constrained variables.
  Two comparable signatures can be ordered, as can up to seven disjoint
  concrete methods of a fresh function. Unknown overlap, order, static
  parameters or cache-dependent world bounds stop the run.
* [Coverage](src/Coverage.antt) checks when the visible methods suffice
  for an empty answer. The exporter can certify a family even before
  the program makes an argument type. See [the inventory](tools/README.md#method-inventories)
  for what the image must guarantee. A new constructor can still inherit
  an old method.

* [Globals](src/Globals.antt) says what a name means, for everything that
  asks. [Loading](src/Loading.antt) loads files of parsed code, and has no
  lookup of its own. [names](../names/README.md) compares both with Julia.

The dispatcher is [Runtime](src/Runtime.antt). The table and the generated
names must agree. The headers of `tools/names.py` and `tools/table.py` give
the commands to regenerate their AnTT files.

## Checking a method choice

A script image contains only part of Julia's method table. The danger
is a plausible answer. If the image has only `f(x) = 1`, a call of
`f(3)` could return 1 even though Julia has `f(::Int) = 2`.
[The judge](src/Rivals.antt) first searches the methods visible at
the requested world. It then asks what the image left out. The runner
and theorem template use this judge for ordinary lookup. The symbolic
scanner uses it before moving past a call.

* [The exporter](tools/omitted.jl) walks the ordinary method table at
  the initial world. It removes methods already represented, including
  signatures whose bodies are absent. The trace tells it where to build
  an index. Only the table can rule a rival out.
* The judge follows the actual callee, argument count and outer type
  names through that index. A key distinguishes an instance, a type
  object and a family with binders. For a new declaration, follow its
  parents to the first declaration in the original image. An old
  signature can name that ancestor. It cannot name the new child.
  Keep the child's kind and the full call for the actual comparison.
  A broken chain or a search exceeding 32 levels gives the unknown
  key, which excludes nothing. A separate test can require the exact
  constructor, even when its arguments include a new closure.
* Each remaining signature must fail to match or lose strictly to the
  selected method. A miss or ambiguity beats nothing. For simple concrete
  signatures and Any the judge can check new tuples. An empty list
  can cover arguments never seen during export.
* For harder leaves, a recorded tuple also carries Julia's list of
  omitted matches. Each must lose even if our subtype test says no.
  A trace may need a tuple the image cannot name. A `reserve` leaf
  then charges every surviving signature as a match. The checker
  itself can exclude two kinds of conflict in the callee. Two type
  objects with different nominal declarations cannot be identical.
  Two instances of the same family with different leading Int64
  parameters cannot agree either (`Fix{1}` and `Fix{2}`, for example).
  A bounded variable alone proves neither conflict.
  More need no method's body: two tuples of different lengths without
  a `Vararg`; two different numbers or names as the same parameter; `Type{X}`
  and `Type{Y}` of different declarations, also if one is a family
  `Y{T} where T`, or of the same with a different parameter at any depth;
  `f(x::T, y::T) where T` for two different concrete types; an argument
  that a slot's `Vararg` can't take; an object that is no type, where the slot
  wants a `Type`; and `Union{}` or `T >: Missing` where the type is neither.
  [clashes.jl](tools/rivals/clashes.jl) compares the whole test with Julia's
  `<:`: two draws of 69 million pairs of slot types, 59 million ruled out in each, and 33 million pairs of a call that Julia compiled and a method, 32.6 million ruled out; none wrongly.
  A union conflicts if all its members do, a variable if its upper bound
  does. In `R{T}` the actual parameter has to satisfy the bound of `T`, and
  two declarations are never the same parameter. A type object is an
  instance of its kind and of `Any`, and of no other declaration.
  For arguments the checker can also follow a parent chain to a
  required declaration. It can inspect the fixed prefix of a tuple
  and an invariant tuple parameter against its upper bound. A
  reference to a closure cannot be a reference to a type object.
  A `Vararg`, an unknown parent or exhausted fuel supplies no such
  evidence. [The tests](tools/rivals/Smoke.antt) keep real matches.
* One unnamed closure need not hide another argument. A `focus` leaf
  tests a known type object or a single invariant parameter with its
  declaration and kind. For example, the axes of a broadcast can
  rule out a method that needs just one axis. A match reduces only
  the extra list of presumed matches. The ordinary test still sees
  every rival. A failed comparison restores the full reserve.
* An open body such as `StridedArray.body` still has kind `UnionAll`.
  A `binder` branch tests this on the actual type object. The exporter
  emits an empty arm only if the kind rules out every remaining method.
  In particular, singleton constraints survive the kind test. Other
  arguments take the original branch (`RivalLaws.other_kind`).
  Applying type parameters can also change union order. A union that
  does not mention a changed variable keeps its existing order, even
  when constructing a fresh union would put the other member first.
  [These cases](tools/programs/union-order) read the members directly.
* A missing branch supplies no evidence. A [complete inventory](tools/README.md#method-inventories)
  or a new ordinary callee without inherited methods can still suffice.
  An exact negative lookup justifies a miss only. For a miss the world must
  lie between the initial and current event counts. Otherwise the call stops.
* A generator runs in the world of its method, before the image's last old
  event. The index names every method omitted from the initial world. Those
  that can't match or lose strictly do so in any earlier world too, so it can
  support a found method there. It can't support a miss, since a method may
  have been there and be gone. For this the exporter writes the old
  methods in Julia's order, the prelude's first.

`methods(f)`, `hasmethod` and a `MethodError`'s list ask which methods match,
in place of calling one. If all types in the question are concrete, the same
guarded choice answers it. A question about all methods of a function needs the
complete list. The order of two methods, neither of which is more specific, isn't
defined in Julia, so a question whose answer shows it stops.

[The laws](src/RivalLaws.antt) show that one unsafe rival anywhere in
a reached list, or one recorded match without a strict defeat, blocks
the answer. They assume no particular list contents. They cannot tell
whether a list is complete. We trust the live table walk, translation,
ancestry, head and arity filters, recorded matches and the history of
the image. An exact constructor branch also trusts Julia to test its
identity against each candidate's first slot with its binders restored.
For a focused argument we also trust Julia to compare a closed slot
or to check the bound and nominal head of an invariant parameter.
An invented empty leaf could pass. Search among held methods and the
specificity test still depend on [Choice](src/Choice.antt). Compiler
answers remain borrowed. This check covers ordinary dispatch. It does
not certify arbitrary reflection, explicit invocation or the evaluator.

The earlier measurement on 100 short scripts in one shared image grew
from 5,362,873 to 5,842,857 bytes, 8.95%. The 6,160,713 Julia steps
stayed the same. Index lookup and comparison still cost host time.
The extra cost for a new type is a parent walk per slot. Without a
recorded tuple the judge may have to compare every remaining signature
for specificity, including ones that would have failed to match.
A shared image may already contain a method that a separate one lacks.
[Run the reuse and theorem checks](tools/rivals/README.md) on fresh images.
Export old inputs again. A saved runner alone cannot acquire an index.

## Running more code

A file statement, a lowered `eval` and a prompt thunk enter through
[thunk_in](src/Calls.antt). Each new statement starts in the latest world.
An exception can leave effects behind and unwind to the caller. See
[the yardstick](../yardstick/README.md) for a runnable example. The
exporter can supply one macro-free lowering at a time, with no embedded
mutable literals. Edition zero in the host queue denotes this request.
The input tree and the world at the request must still match on return.
A program's own evaluation hook is an ordinary call. Blank modules use fresh
numbers after the initial image. Their imports and defaults are unsupported.

[The prelude](prelude/Prelude.jl) handles a single outer `macroexpand`
by invoking its method. It accepts a few literal results and fully escaped
trees made of calls, indexing, assignments, blocks and tuples. It declines
in-place expansion, hygiene and nested macros. Run the prelude comparisons
with `julia -O1 --startup-file=no --threads=1 -C x86-64 prelude/test.jl`.

## Big integers and files

[GMP](src/GMP.antt) uses the signed size and little-endian 64-bit limbs
of a `Base.GMP.BigInt`. Operations read their sources before writing the
destination, even for an alias. The model retains storage, including after
a clear-only finalizer. It declines explicit finalization and reading
`alloc`. It does not predict allocation size, address stability, collection
or the contents of spare limbs. Stay within live, normalized limbs. The
storage limit is 4096 bits. Power also bounds its estimated result.
Factorial takes arguments up to 250. The binomial recurrence takes at most
250 steps and bounds the bit width of its nonnegative top times the step
count by 4096. For a negative top it changes the top and alternates signs.
Division rounds toward zero or either infinity. Remainders use the chosen
quotient. A zero divisor at the foreign call stops.

Integer input starts at a byte offset into a Julia string with at most
4096 bytes remaining. The raw call takes an explicit base from 2 to 62.
It stops reading at NUL and leaves the destination unchanged on invalid
input. Julia handles prefixes and its own validation before this call.
See [the boundary tests](tools/programs/big-integers/README.md). Several
GMP calls and MPFR remain outside this model.

[The flat host](src/Host.antt) handles the synchronous open used by
`touch`, without truncation. The libuv request layout follows the 64-bit
Linux build. Only the result slot is modelled. The host uses a fixed clock
and a fixed umask of 022. It cannot reproduce wall time, directories,
temporary paths or an event loop.
