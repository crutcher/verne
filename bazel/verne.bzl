"""Rules for Verne's data: Julia's stdlib as one directory, and a binary that carries data in its runfiles.

`rattle_binary` has no `data` attribute, and Rattle isn't edited here, so `binary_with_data` wraps one
(#2967; an upstream-rattle candidate, docs/rattle-notes).
"""

def _julia_stdlib_impl(ctx):
    out = ctx.actions.declare_directory(ctx.attr.name)
    args = ctx.actions.args()
    args.add(out.path)
    seen = {}
    for f in ctx.files.srcs:
        root = f.owner.workspace_root
        rel = f.path[len(root) + 1:] if root else f.path
        if not rel.startswith("stdlib/"):
            fail("%s is not under its repository's stdlib/" % f.path)
        rel = rel[len("stdlib/"):]
        if rel in seen:
            fail("%s: both %s and %s" % (rel, seen[rel], f.path))
        seen[rel] = f.path
        args.add(f.path)
        args.add(rel)
    ctx.actions.run_shell(
        outputs = [out],
        inputs = ctx.files.srcs,
        arguments = [args],
        command = 'out=$1; shift; while [ $# -gt 0 ]; do mkdir -p "$out/$(dirname "$2")" && cp "$1" "$out/$2" || exit 1; shift 2; done',
        mnemonic = "JuliaStdlib",
        progress_message = "Laying out Julia's stdlib in %{output}",
    )
    return [DefaultInfo(files = depset([out]), runfiles = ctx.runfiles([out]))]

julia_stdlib = rule(
    implementation = _julia_stdlib_impl,
    doc = """One directory of stdlib packages, `PKG/Project.toml` and `PKG/src/**`, as Julia's install has them
in `share/julia/stdlib/vX.Y/` and as verne's `using` reads them (`LIB/PKG/src/PKG.jl`).

Each source is a file of some repository's `stdlib/PKG/` (`@julia_src`, or an external package given
that layout by `add_prefix`); two sources for one path are an error.""",
    attrs = {
        "srcs": attr.label_list(allow_files = True, mandatory = True),
    },
)

def _binary_with_data_impl(ctx):
    binary = ctx.executable.binary
    out = ctx.actions.declare_file(ctx.label.name)
    ctx.actions.symlink(output = out, target_file = binary, is_executable = True)
    runfiles = ctx.runfiles(ctx.files.data).merge(ctx.attr.binary[DefaultInfo].default_runfiles)
    for d in ctx.attr.data:
        runfiles = runfiles.merge(d[DefaultInfo].default_runfiles)
    return [DefaultInfo(executable = out, files = depset([out]), runfiles = runfiles)]

binary_with_data = rule(
    implementation = _binary_with_data_impl,
    doc = """`binary`, under this target's name, with `data` in its runfiles: `bazel run`, a test's
`data` and `bazel-bin/PKG/NAME.runfiles/` see them. The executable is a symlink to the binary's.""",
    executable = True,
    attrs = {
        "binary": attr.label(executable = True, cfg = "target", mandatory = True),
        "data": attr.label_list(allow_files = True),
    },
)
