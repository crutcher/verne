# Pinned stdlib sources (#2355)

Each folder is one package of Julia's stdlib, as the reference Julia ships it in
`share/julia/stdlib/v1.14/PKG/`. Of each package, three parts are copied byte for byte: its
`Project.toml`, its licence when it has one (`LICENSE.md`), and every file under `src/`. Its docs and
tests are left out. These are the reference's sources, not transcriptions: verne runs them as they are. A
package verne can't run yet shows up as a refusal or an error, never as an edited copy.

- `bun tools/typescript/src/stdlib.ts add PKG...` copies packages (it needs the reference Julia).
- `bun tools/typescript/src/stdlib.ts --check` is a static presubmit step. It fails on any byte that
  differs from the reference Julia's, and on any file of the three parts that is missing or extra.
- With no argument, `stdlib.ts` lists the packages, with their file counts and sizes.

Pinned so far: Dates, Logging, Printf, Random, SHA, Test and Unicode. They are the packages whose
loads layer 7 measures, and what they use from the stdlib.

`require` (layer 6) loads `PKG/src/PKG.jl` from here, through the same file-reading binding as
`include`. The host's stdlib root is a session input, as the working directory is.

The same packages, and every other in the reference's tree, are also fetched by Bazel as `//bazel/julia:stdlib`
(#2967, [bazel/julia](../../../../bazel/julia/README.md)); these seven are byte-identical to it.
Whether these copies stay, as an offline fallback, or go is #2971.
