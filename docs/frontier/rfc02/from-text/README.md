# From Julia file bytes to output

The [rulebook comparison](../rules/source/README.md) describes the extra
forms and the library used to check them. The examples below run with the
original library.

[Three.antt](src/Three.antt) starts with the 15 bytes of [three.jl](examples/three.jl). In the model, the program returns normally, writes `3\n` on stdout and writes nothing on stderr. The proof computes the parse, lowering, translation and run.

Use the repository's Bazel, Bun, Rattle and Julia 1.14.0-rc1. Set `JULIA` and `ANTT` to the binaries if needed. Set `EVAL_WORK` to a scratch directory with a few GiB free. Run here **only on trusted programs**. Julia executes a copy of the file in a fresh directory to propose the answer.

```sh
bun from-text.ts examples/three.jl
bun from-text.ts --examples
bun count.ts > "$EVAL_WORK/table.tsv"
```

The first command prints the checked theorem or a diagnostic. The second checks all three files and the conditional proof for all inputs to `gcds`. The third checks all conformance files and 200 Base documentation examples. [sample.ts](sample.ts) draws whole prompt groups without replacement using a seeded hash. The groups use the yardstick display convention. An uncaught error stops a group.

Each run prints its scratch directory. It contains the image, submitted modules and checker log. [library.jl](library.jl) exports a partial image from fixed library calls without seeing the program. For prompts only, it adds a display function. [project.ts](project.ts) obtains generated types and dependency contracts from Bazel's lowerer target. It mounts the definition and proofs beside the lowerer's specs in scratch space, rewriting import prefixes. Rattle's contracts step checks these AnTT modules. The source directory has no standalone AnTT project manifest.

[Front.antt](src/Front.antt) lexes, parses, validates and makes expressions. It lowers each form with the globals left by the previous one. [Translate.antt](src/Translate.antt) maps lowered IR to machine data or gives `none`. It handles scalar literals, calls, untyped global stores, local assignments, branches, loops and individual named methods with simple type names. It rejects method redefinitions, global writes inside methods, keyword calls and unsupported IR. It installs a translated method directly. The file theorem uses `drive` with 12,000 moves per thunk (6,000 in the examples). The proof skips idle moves after an ending by `early_is`.

The runner checks rc1's proposed answers. `equal` covers normal return and the bytes of stdout and stderr separately. It does not compare how the streams interleave. `equal_before_report` covers stdout and the uncaught exception type, excluding Julia's error report and backtrace. If the message omits the type, the corpus runner may repeat the file to catch the exception. A failed equality alone cannot reveal what the model printed. If stage search reaches its limit, the corpus runner tries the output equality and can check for a definition stop or translation refusal. Unresolved rows stay unclassified.

[Gcd.loaded](src/Gcd.antt) proves that the text compiles. `Gcd.computed` shows that whenever `unknown.Gcds.plain` yields a value, the compiled method returns it under any caller, with any heap. Fuel bounds only `plain`. This proves neither general termination nor mathematical gcd.

No proof connects the executable, translation, partial image or host to rc1. See [what remains trusted](TRUST.md).
