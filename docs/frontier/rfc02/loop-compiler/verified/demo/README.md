# Thirteen compiled loops, each beside Verne

[The suite](src/suite.rt) holds the source of the [thirteen loops](../../cases), an input and the
expected answer for each. [The driver](src/main.rt) parses and installs one at a time on Verne's
small `Base`, then calls `Main.f` twice: with Verne's `s_listen`, and with [the compiled
function](src/choose.rt). Both have to give the expected answer and no events. The loop without an
end should run out of fuel, the trap should throw a `DivideError`.

It exits with 0 if all is well, otherwise with the number of the first loop that failed. That the
driver can't panic and always ends is proved. The comparisons are run, not proved; the theorems are
in [the folder above](../README.md), whose command builds and runs this binary.
