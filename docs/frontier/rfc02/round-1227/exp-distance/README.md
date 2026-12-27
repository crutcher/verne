# Float64 exp in Julia 1.14.0-rc2

This directory contains a proof about a function extracted from the 64-bit
Julia specialization of `Base.exp`. Start at [the result](REPORT.md).
The type of [all_finite](src/All.antt) gives the precise claim.
[Witness.antt](src/Witness.antt) gives two concrete inputs where rounding
makes a difference.

## Reproduce

Run these commands from this directory. They use Bun, the installed x86-64
Julia release candidate, the AnTT checker and the library trees listed in
[antt-project.json](antt-project.json). For a different installation, adjust
the absolute paths there, in [extract.ts](extract.ts), [native.ts](native.ts) and below.

```sh
nice -n 19 bun extract.ts
nice -n 19 bun native.ts
nice -n 19 antt check --no-cache -j 2 --process-memory 4GiB src
OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 nice -n 19 /opt/julia-1.14.0-rc2/bin/julia -O1 --startup-file=no --threads=1 -C x86-64 probe.jl
```

1. The extractor compares two installed Julia files with the copies in
   `given/`. It checks the 256 table words against the source literals.
   It rebuilds both proof inputs in memory and requires byte equality with
   [Words.antt](src/Words.antt) and [Typed.antt](src/Typed.antt).
   To regenerate these two files intentionally, use
   `nice -n 19 bun extract.ts --write`. Inspect the diff and repeat the checks.
2. The second extractor checks [Machine.antt](src/Machine.antt) against
   the installed Linux x86-64 specialization. It needs this system image
   and read access to the Julia process's own memory map. Use
   `nice -n 19 bun native.ts --write` only to regenerate this file.
   A different build can require changes to the extractor and proof.
3. AnTT checks the whole project, including the table certificate and both
   witnesses. Look for zero rejections and zero holes. Natural number
   computation uses the checker's native extension.
4. [probe.jl](probe.jl) calls the installed function at the witnesses and
   around the cutoffs. Its signed errors use a 256-bit BigFloat comparison.
   No part of the proof depends on these measurements.

## Follow the argument

[typed.jl](typed.jl) asks Julia for optimized typed code. It matches the
branch targets, the incoming values at the join and the return. It prints
operations, operands and literal bits. The extractor translates this small
vocabulary and supplies the matching branch structure. Each `v` number
in the generated terms is Julia's instruction number. The seven flags mean
fuse when true and split when false. In order they control the index, the
two residual steps, the three polynomial steps and the table correction.

- [Source](src/Source.antt) and [All](src/All.antt) relate the generated
  operations to the arithmetic proof. They also check the one-based tuple
  index, the signed shifts and the branch conditions.
- [Index](src/Index.antt), [LogStep](src/LogStep.antt) and
  [Reduce](src/Reduce.antt) split the input into a power of two, a table
  index and a small remainder. [Table](src/Table.antt) checks the actual
  packed data by integer arithmetic.
- [Kernel](src/Kernel.antt) bounds the exact polynomial.
  [Round](src/Round.antt) uses the library's rounding checker for all eight
  polynomial evaluations. [Combine](src/Combine.antt) adds their errors to
  the approximation bound. [Exp](src/Exp.antt) checks that the register
  programs implement the same operations as the extracted polynomial.
- [Restore](src/Restore.antt) combines the table and the small correction.
  [Scale](src/Scale.antt) and [Exp](src/Exp.antt) establish a single
  rounding of a nearby value. [Ulp](src/Ulp.antt) converts this to units
  of the last place. [Gradual](src/Gradual.antt) handles the second rounding.
  [Range](src/Range.antt) accounts for all finite inputs.

## Check the installed code

[native.jl](native.jl) requests disassembly of the loaded method. It
requires a code origin and checks the bytes against that address. It
restricts reads to the executable and read-only mappings of the system
image in its own process. It resolves each literal from the next
instruction address and the signed displacement. It checks the table at
the address computed by the method against Julia's tuple and the words
in the proof. It also checks each short jump's destination.

[native.ts](native.ts) walks the register assignments in the straight-line
block. The generated names are byte offsets. The listing must match a
fixed prologue and branch sequence. The extractor gives these branches
their meaning by hand. Inspect this part beside `tail` in the generated
file. [Link](src/Link.antt) proves equality to the typed function with
all seven choices split. It checks the reversed operands, the byte used
as table index, the 32-bit writes before the exponent shift and the
order of the tests.

## Limits

The proof starts at the generated AnTT terms. It assumes the Julia query
and translators describe the intended program. The typed
translator uses a fixed control flow and interprets Julia intrinsics by hand.
The second translation trusts the disassembler and the interpretation of
the instruction subset. It assumes the usual calling convention, a working
runtime poll and stack, and stable constants. Neither path verifies dispatch,
the compiler, the full instruction set or execution on the processor.
The result covers independent local multiply-add choices with binary64 arithmetic,
round to nearest with ties to even, gradual underflow and no traps. It says
nothing about further reassociation, other rounding modes, nonfinite inputs,
floating-point status flags or other methods of `exp`.
