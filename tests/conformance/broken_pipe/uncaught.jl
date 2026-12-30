# A write to stdout, a pipe whose reader has closed, fails (#3371, #2416): rc2's `uv_write` throws
# `IOError("write: broken pipe (EPIPE)", -32)` from the `println`, and uncaught it ends the run.
f() = println("lost")
f()
