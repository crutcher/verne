# Generate a checked jump

From this directory, with the repository toolchain and Julia 1.14.0-rc1
(`JULIA`), run

```sh
nice -n 19 bun emit.ts
nice -n 19 bun emit.ts --check
nice -n 19 bazel test --jobs=2 //docs/frontier/rfc02/emit/...
nice -n 19 bun emit.ts --refusals
```

The first command lowers Julia functions, checks their instructions
against the [programs image](../stackless/basis/src/ProgramsImage.antt)
and [Base image](../unknown-inputs/src/BaseImage.antt), writes Rattle
and AnTT, then builds all three libraries. The second compares each
generated file byte for byte before building. Use `--write` to stop
before the build during development. The [benchmark](bench) measures
complete calls. The [tests](src/tests.rt) also compare checkpoint bytes
at individual budgets and check that jumps actually take place.

The inputs are [methods.txt](methods.txt) and the methods visible to
[Julia](tools/lower.jl). For example, to check the body of `s` from
a source file while keeping the rest of the installed table, run

```sh
nice -n 19 bun emit.ts --check --source ../unknown-inputs/programs.jl s
```

Julia includes the file, so use trusted source without top-level output.
The supplied Main method must match one in the programs image, including
slot count and lowered instructions. Additional positional names request
additional rows. The image must already contain their definitions and the
interpreter must know how to represent them. This command does no image
export. The check covers the selected methods and the two Base gcd methods.
It cannot establish that a source file has the same global environment.

## A complete call in another image

In a private copy of `unknown-inputs`, generate a standalone proof with
`flatten.ts --dispatch`. Keep its image and proof side by side. From
this folder run the following with the same name, source, line and
types as that command.

```sh
nice -n 19 bun emit.ts --call "$project/src/$image.antt" --proof "$module" \
  --source "$file" --line "$line" --types "$types" -- "$name"
```

Use `--select-only` in place of `--proof "$module"` to check the event
lookup and input support. That mode builds nothing. See [the measured
run](../unknown-inputs/next-method) for an automated example.

[call.ts](tools/call.ts) uses the call and cost equations from this
export. Its output goes into a fresh `binary/` beside `src/`.
[direct.sh](tools/direct.sh) calls Rattle directly. It uses the prebuilt
standard library and toolchain described by
[common.sh](../lanes/running/common.sh). Set `RATTLE` to the full checkout
and, if needed, `RATTLE_BIN` to the compiler and `BAZEL_ROOT` to an
existing output tree with the standard library proofs and Linux logic.

Run `binary/instant` with unsigned decimal input bits, using 0 or 1 for
a Boolean. Pass the scalars in order, then the elements of the vector
if there is one. It prints result bits and moves. With a vector there
is a third number. A 1 means a bounds error, with the offending index
in the result field. A 0 means a normal return.

For every caller, the contract of `run` states what the caller observes
after exactly that many moves. The input and output tags are fixed in
`binary/specs/Lib.antt`. For one read-only vector the contract assumes
the header and storage described by `unknown.Arrays.Has`. It covers
return and the throw before unwinding. The command line just exercises
this function.

Only loop-free calls with supported word expressions work here. Scalar
calls need a single result tag. A reader can return an integer or raise
one form of bounds error. There is no table installation, budget check
or mid-call resume. In particular an ID in this image cannot stand for
an ID in the installed stackless machine.

## Where a row comes from

The image fixes dispatch and the available frame and word tags.
[image.ts](tools/image.ts) joins method events to those tags.
[paths.ts](tools/paths.ts) follows lowered instructions from loop
heads, splitting on branches and pausing at calls to other user methods.
It records the last write to each changed slot or SSA cell on a path.
Each complete path writes its frame immediately. A cell skipped by a
branch keeps the value left on its previous visit.

[write.ts](tools/write.ts) writes guards, operations, stores and a proof
for each path. The numbers in the operation rules include calls and
returns. A comparison may produce its Bool inside a callee. The proof
splits at that move. Reduction of the Julia definition checks the count,
the expressions and the entire resulting state. A guard failure or a
short allowance leaves the state untouched. The interpreter can take
over at the same instruction.

The [catalogue](table.tsv) gives each method, event, world, argument
types, compiled entry and proof. It describes three typed lookups.
The generated [scalar table](src/rows.rt) checks the world, method, argument
tags, pc, widths and live inputs. A row can offer a return only with a
move left to pay for it. [The driver](src/lib.rt) stitches rows under
`Action`. The [shared jump loop](../jump/src/lib.rt) handles the return,
log, stopping reasons and ordinary interpreter moves. Its one proof
uses the contract of a table, with no list of methods.

[Rule.invalidated](../jump/specs/Rule.antt) rules out *all* hits when
lookup receives the world after an event is appended to this history,
including any new method. The executables use immutable images and
pass their fixed world numbers. The scalar table also declines the
separate depth image.
A world number is local to a particular history. Equal numbers in two
unrelated images give no authority to share code. There is no live
method installation here. [Table](specs/Table.antt) applies the rule
to a frame. The [vector](vector) and [binary](base) machines have
their own `pick` functions. Their types fix the method and arguments.
Each checks the world. All three use the same `jump::drive` theorem.

## What a person supplied

The first five entries use the same path finder and writer. There is
no per-method proof template for those rows. People supplied arithmetic
rules and move counts for the supported instructions and extended the
interpreter where needed. The two other entries need extra rules.

| Method | What the generated row does | Hand work beyond shared code |
|---|---|---|
| `s` | Takes 24 moves per round. Hands off the last test. | Name only |
| `gcds` | Reserves 36 moves. Charges 36 or 35. Can return in 17 plus one. | Name only |
| `power` | Charges 267 or 260 per round. | Added dispatch, tags, checkpoint and a 228-move shift by one with a cursor. |
| `pairs` | Switches between two loop heads. | Added interpreter method and checkpoint tags with `twice`. |
| `twice` | Yields at both calls to `s`. Resumes after each. | Added dispatch and call support with `pairs`. |
| `total` | Takes a 70-move read path. | [Heap rule](tools/vector.ts), [reader](reader) and [adapter](vector). |
| `Base.gcd` | Applies three path lemmas and checks the last return directly. | [Binary loop rule](tools/binary.ts), [word operations](word), [compact machine and path proofs](base). |

Only the first five use the ordinary stackless machine. Its checkpoints
include an interrupted shift. There is no binary startup checkpoint.
The other two adapters run one top-level call each. Their local path
proofs still quantify over callers. The vector proof requires a matching
heap view and the machine starts after one dispatch move. The Base
machine may refuse the zero or overflow arms or a negative second input.
It models pauses with a bounded cursor. The comparison with single ticks
there uses the same decoder to install a new frame at the last move.

Line counts include comments and blanks. The generator prints the
Rattle, spec and proof counts for each row, excluding the catalogue,
module lists and shared lookup. Hand counts cover code and proofs,
excluding tests, demos, build files, docs and generated interpreter
code. For `power` and the pair `pairs`, `twice`, count the added lines
under `stackless` in `6be27cfb2` and `08be98105` respectively, omitting
`README.md`, `tests.rt`, `demo` and `src/code.rt`. Those changes added
39 and 37 generated interpreter lines respectively. The first two
methods were already interpreted. Their old handwritten jumps remain
in [jump](../jump) for comparison.

To see the additions for the two interpreter changes, run

```sh
for change in 6be27cfb2 08be98105; do
    nice -n 19 git show --format='' --numstat "$change" -- ../stackless
done
```

The following counts give the extra vector code, the extra Base code
and the shared handwritten generator and scalar adapter, respectively.
The shared count includes the instruction prices and the loop invariant.
It excludes the driver interface and prefix proof in [jump](../jump).

```sh
nice -n 19 wc -l tools/vector.ts reader/{src/lib.rt,specs/*,proofs/*} vector/{src/lib.rt,specs/Lib.antt,specs/Read.antt,proofs/Lib.antt}
nice -n 19 wc -l tools/binary.ts word/{src/lib.rt,proofs/*} base/{src/lib.rt,specs/*,proofs/Lib.antt}
nice -n 19 wc -l emit.ts tools/{image,lower,paths,write}.* specs/Table.antt proofs/{Driver,Invariants}.antt src/lib.rt
```

## First ten refusals

`--refusals` tries Base methods with bodies in programs-image event order
and records the first refusal per distinct name. This tests compiling a
body as a row. A call site may already know a shortcut for that operation.
Event 237 belongs to Core. The first obstacle is shown at its Julia pc.

| Event | Name | pc | Reason |
|---:|---|---:|---|
| 234 | `>` | 3 | Returns a Bool where the row expects an integer |
| 235 | `<` | 2 | Call to `slt_int` |
| 236 | `+` | 2 | Call to `add_int` |
| 238 | `Colon` | 4 | Indirect call |
| 239 | `UnitRange` | 11 | Call to `unitrange_last` |
| 240 | `unitrange_last` | 2 | Call to `>=` |
| 241 | `>=` | 2 | Call to `<=` outside the vector rule |
| 242 | `<=` | 2 | Call to `sle_int` |
| 243 | `iterate` | 2 | Call to `isempty` |
| 244 | `isempty` | 3 | Call to `first` |
