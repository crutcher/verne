"""`rattle_files`: files as a crate of byte constants, since Rattle has no `include_bytes!`."""

load("@rattle//bazel:rules.bzl", "rattle_library")

def rattle_files(name, srcs, strip = ""):
    """A crate named `name` whose root is generated from `srcs`: a `pub const` of each file's bytes (a long file in parts, see embed.py),
    named after its path (less `strip`) in capitals, and `FILES`, every (path, bytes) pair.

    Call it in a package of its own, since a crate takes its package's proofs/ and specs/. A file's
    path may not hold a space, which would split the generator's arguments.
    """
    native.genrule(
        name = name + "_rt",
        srcs = srcs,
        outs = [name + "_lib.rt"],
        cmd = "python3 $(location //bazel:embed.py) $@ '%s' $(SRCS)" % strip,
        tools = ["//bazel:embed.py"],
    )
    rattle_library(
        name = name,
        root = ":" + name + "_rt",
        srcs = [":" + name + "_rt"],
        specs = [],
        proofs = [],
        const_eval = True,
        deps = ["@rattle//library/std"],
    )
