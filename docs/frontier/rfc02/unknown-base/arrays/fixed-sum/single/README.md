# One Float32 result from a tree of additions

`Narrow.antt` uses `julia.Floats.binary` with `add` and `single`, the RFC's
`add_float` at 32 bits. The tree is supplied by the scheduling proof.
`run` gives its reference bits and `eval` describes possible executions.
Each load copies the low 32 bits. Each addition must agree with the RFC
except that a NaN result can be any NaN. This assumes round to nearest
with ties to even, gradual underflow and masked exceptions.

`commute` permits exchanging operands at one addition. `matches` proves
that the integer mask and comparison detect exactly the NaNs. `result`
proves existence and uniqueness of the returned bits. Empty returns +0.
One word passes through unchanged, even a signaling NaN. For two or more
words the tree must end in an addition. Replacing a final NaN with
`0x7fc00000` recovers every bit of the RFC result. The shared trace
constructor `pad` denotes −0, so it cannot represent the empty result.

The file does not check indices, the choice of tree, a binary, or the
processor. From the assembled fixed-sum AnTT project, run

```sh
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 2500MiB src/Narrow.antt
```
