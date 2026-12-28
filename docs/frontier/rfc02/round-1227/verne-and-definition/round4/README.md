# Check one proposed replacement for a whole session

Run from the repository root with the local yardstick, Rattle checkout,
Julia rc1, Bun, GNU tar with zstd and AnTT installed (see the README of this round).
EVAL_WORK points to a scratch directory. No build or network is needed.
The local Git object for fd2e374bf must be available.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh D0426
FRESH=1 nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh
```

The first checks the named session, then runs the replacement with
main-pace/verne-head. Only Verne writes the answer to stdout. The path
on stderr contains the generated D0426.jl and src/Batch0.antt. Try any
ID from lot.tsv. The wrapper knows these twenty exported images. It
cannot turn a fresh source file into an image. Failure stops the script.
The second command repeats the entire study, including the separate
vector experiment, with AnTT's cache bypassed. Omit FRESH=1 for a warm
check. Each run leaves a new project under EVAL_WORK. Run one at a time.
The full command runs six bounded AnTT processes in sequence. It keeps
the native extensions for numbers, characters and strings enabled.

## Follow a certificate

1. DRAW.md records the rule, predictions and rejection criteria. draw.ts
   uses the recorded move count as a size metric and as the fuel bound.
   check.sh checks digests against the archive. The relation between
   text and image still rests on the external export.
2. lower.jl parses each original prompt. It proposes ordinary Julia.
   The templates are deliberately narrow and can be wrong on other code.
   No entry in the reference results supplies program text. Some static
   cases fold away. For instance, no two-byte match can start at the last
   byte, and reducing the empty vector with an initial value yields that
   initial value.
3. source.ts stages the archived definition with its three repairs and
   the image's own method selector. The image bundles expected answers.
   Source.antt takes only the function from the singleton call record.
   With a single thread, a host that accepts every write, and no other
   requests allowed, the run must end in nothing and every write must be
   an acknowledged stdout write. It concatenates the bytes.
4. target.ts stages the CLI specifications at the revision in main-pace.
   It uses the existing declaration reader and checks two extra type
   shapes against the Rattle sources. This staging, the binary's build
   and actual file access are outside the theorem. Target.antt supplies
   a successful read under a fixed file name. Bridge.antt expects only
   stdout writes, an empty final stderr report and status zero. It checks
   the bytes in order. It ignores write boundaries and state after exit.
5. join.ts gives AnTT the exact proposed file bytes in src/Batch*.antt.
   The proof is a pair of reflexive equalities. It checks success and
   equality to the original observation. No runs of the proposed text
   and no reference outputs are needed to construct that term.
6. Only after that check, binary.ts reruns both archived forms of each
   original, and each replacement. observations.ts compares the two ways
   the yardstick treats display. The last test records each first blocker
   on the remaining bracket sessions in rest/skips.

## Two input vectors of your choice

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh --vectors 1,2 1,2,3
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh --vectors '' ''
```

Enter comma-separated signed decimal Int64s. Use an empty argument
for an empty vector. This runs D0534's three observations with the two
vectors already supplied. For the first command the output is false,
false, true on separate lines. Both vectors in the second command are
empty, so only the first answer changes. No Julia process runs in this
mode. The command still needs the D0534 image and local CLI sources.
Each invocation leaves pair0.jl and src/Pairs.antt in its work folder.

* Find.opened changes four literal cells of the archived first prompt.
  Find.anchor checks that the old words give back the original state.
  Prompt.anchor identifies the entire state after move 706 for every
  choice of those words. The next statement starts the second prompt
  (D0534Image.antt, line 3497). No stdout has been discarded in Both.equal.
* For other lengths, Prompt.ready is an input convention. It starts
  at that boundary, updates both dimension cells and supplies new backing
  cells, byte sizes and optional addresses. The two references stay
  distinct. This does not show that Julia can allocate all these states
  or that a particular choice of numeric addresses is physically valid.
  The result holds for every choice. The contents must be 64-bit words
  and each byte size must be below 2^64.
* Prompt.all splits once at the length comparison. With equal lengths,
  it checks the foreign call at move 1927. AnyLength.compare proves the
  real runtime call returns normally without changing the state. The
  zero test after sign extension agrees with pairwise equality, including
  on aliased backing segments. Packed.same proves the arithmetic for
  any byte width. Neither lemma says anything about ordering.
* Both.sessions compares the rest of the actual three-prompt source
  evaluation with the parsed vectors.jl body starting with two globals.
  Each vector is represented by a tuple with an identity tag and a
  tuple of words. Both.equal starts the source at image entry for two
  words per vector. This extra body is separate from the twenty
  closed translations made by lower.jl.
* For each newly entered pair, vectors.ts emits a candidate prelude and
  a theorem about the full file. Both.Installed checks the exact body
  suffix, the full process after parsing and running the first two
  statements, and agreement of the CLI observation with Prompt.prompt.
  The conversion from shell arguments to theorem parameters is outside
  AnTT. There is no general proof of a decimal printer or of the binary's
  capacity. The driver stops on a failed check.

To repeat the exploratory readback from a complete project, change to
the directory printed by check.sh and run the following. The symbolic
Boolean at move 1939 is large. The survey follows concrete Boolean
answers to suggest cuts. It plays no role in the proof.

```sh
nice -n 19 taskset -c 0 timeout -k 1 90s \
  "$HOME/.local/share/rattle-toolchains/3237c149/antt" nf -j 1 \
  --process-memory 3GiB src/Find.antt survey >survey.raw
grep -oE '\([0-9]+, some \(.{0,64}' survey.raw | head
```
