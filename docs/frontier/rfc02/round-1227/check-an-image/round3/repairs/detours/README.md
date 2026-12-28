# Keep the exporter's driver out of a program image

D0988 starts with `startswith("Julia")("JuliaLang")`. Export just that
two-line documentation example from the corrected archive with the
binder repair. The image contains a method for `Main.Export.detours`
and an alias `Main.Export.Toy.P`. A reader in a fresh session has neither.
The exporter runs this driver to collect extra library methods. The
driver itself has no counterpart in the program.

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/run.sh` from the repository root.
The test in `regenerate.sh` expects both names before `scope.patch` and
neither after. A missing nested method should stop the guarded replay.
The patch removes only the driver's own new questions at their source.
It leaves earlier questions alone. This is specific to the present driver.
