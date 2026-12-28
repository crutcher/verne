# Julia's pinned source, as Bazel data (#2967)

Verne follows Julia 1.14.0-rc1 (commit `31c5bbd047612f15edd28bc59753774b3a217f99`, the one
`tests/conformance/julia_tests/files.txt` pins; upstream's tag `v1.14.0-rc1` names it). `MODULE.bazel`
fetches that source as repositories, pinned by sha256, so nothing reads a local Julia clone or install:

| Repository | What | Targets |
|---|---|---|
| `@julia_src` | JuliaLang/julia's tarball at the commit ([julia_src.BUILD.bazel](julia_src.BUILD.bazel)) | `:base` (`base/**`), `:stdlib` (each in-tree package's `Project.toml`, `src/**`), `:tests` (`test/**`, `stdlib/*/test/**`, `Compiler/test/**`), `LICENSE.md`, `VERSION` |
| `@julia_sha` | SHA.jl at the commit rc1's `stdlib/SHA.version` names, put at `stdlib/SHA/` by `add_prefix` ([stdlib_package.BUILD.bazel](stdlib_package.BUILD.bazel)) | `:stdlib` |

`//bazel/julia:stdlib` (`julia_stdlib` in [../verne.bzl](../verne.bzl)) lays both out as one directory,
`PKG/Project.toml` and `PKG/src/**`, as Julia's install has `share/julia/stdlib/v1.14/` and as verne's
`using` reads it (`LIB/PKG/src/PKG.jl`). Built, it is `bazel-bin/bazel/julia/stdlib`; in a binary's
runfiles, `_main/bazel/julia/stdlib`.

`//crates/verne/cli/verne:verne_lib` is the `verne` binary with that directory in its runfiles
(`binary_with_data`, since `rattle_binary` takes no `data`: Rattle note #2972). The `rattle_binary`
keeps the name `verne`, because a crate's name is its target's name: its specs and the tools
(`//PKG:NAME.dev`) go by it.

`tools/typescript/src/julia_tests.ts` reads Julia's tests (`test/`, `stdlib/*/test/`, `Compiler/test/`) and
the paths of `base/` and `stdlib/` from `@julia_src` when the commit it is asked for is the one pinned here
(`bazel cquery @julia_src//:tests` fetches it and names its directory), so it needs no Julia clone;
`JULIA_SRC` names a clone to read instead (#2970).

**Adding an external stdlib package** (one of rc1's `stdlib/PKG.version` files): one more
`http_archive` in `MODULE.bazel` at the `PKG_SHA1` that file names, with
`add_prefix = "stdlib/PKG"`, `build_file = "//bazel/julia:stdlib_package.BUILD.bazel"` and the
tarball's sha256, and its `:stdlib` in `//bazel/julia:stdlib`'s `srcs`. Two sources for one path fail
the build.

**Moving the pin** (docs/julia-bump.md): the commit, `strip_prefix` and sha256 of `@julia_src`, and
each external package's commit from the new tree's `.version` files.
