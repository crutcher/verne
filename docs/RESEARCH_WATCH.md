# Research watch list

Places to search and re-check for outside work that could change Verne's plans, and why each matters.
It is a list of sources. Findings and decisions go on the issue each entry names (plans live in issues).

**How to use it.** When a research issue, a planning pass or a periodic re-check needs outside context,
start here. Search these places first, then post what you found on the issue. Add an entry when a source
proves useful twice, or when the maintainer names one. Keep each entry to what to look for, not what was
found.

**Priority.** Lower than getting Julia's standard library working (the maintainer, 2026-12-26).

**Scope.** We watch, we don't build. Where an entry concerns Rattle itself (its toolchain, its targets),
the Rattle stream is notes only: no Rattle edits, forks, builds or bootstraps here.

## Rattle ecosystem

| Source | What to look for | Issue |
|---|---|---|
| https://madewithrattle.com | Projects built with Rattle: published toolchains or pre-built compilers, CI setups, Wasm or other targets, libraries that overlap ours (numbers, strings, parsers), proof libraries | #2334 |
| https://github.com/RattleNative/rattle-wasm | Rattle → Wasm: status, which Rattle versions it tracks (against our pin, [TOOLCHAIN.md](TOOLCHAIN.md)), what subset of std, allocation, panics and IO it supports, and whether contracts and proofs carry over. We don't build our own Wasm pathway | #2334 (track 2) |
| https://github.com/anthropics/rattle (releases, tags, issues) | Binary releases or toolchain images that would replace bootstrapping from source in CI | #2334 (track 1) |

## GPU kernels and WebGPU

| Source | What to look for | Issue |
|---|---|---|
| CUDA.jl, GPUCompiler.jl, KernelAbstractions.jl (JuliaGPU) | Which subset of Julia each accepts as a kernel, how it rejects the rest, and how host and device code interoperate (the model for mixed mode) | #2335 |
| The WebGPU and WGSL specifications (W3C GPU for the Web) | What a Wasm build of Verne would need to reach the GPU without vendor driver FFI: the host API and WGSL's arithmetic (IEEE behaviour, missing types) | #2335, #2334 (track 2) |
| Verified and proved kernel compilers (the literature) | What correspondence such a compiler claims between a kernel and its source, under which model of the device's arithmetic | #2335 |

## Julia

| Source | What to look for | Issue |
|---|---|---|
| https://github.com/JuliaLang/julia (release branches, NEWS.md) | The reference version's progress (1.14.0-rc2, then 1.14.0), and changes to lowering or Base that our ports follow | #366, #3099 |
| JuliaSyntax and JuliaLowering (as packages, and as vendored in the julia repository) | Lowering's contract, which our IR follows (IR parity) | #368 |
