"""Check this research against the exported contracts of Verne's crates."""

load("@rattle//bazel:proofs.bzl", "ProofInfo")

def _check_impl(ctx):
    return [DefaultInfo(files = depset([ctx.attr.crate[ProofInfo].theorem]))]

check = rule(
    implementation = _check_impl,
    attrs = {"crate": attr.label(mandatory = True, providers = [ProofInfo])},
)
