# Capture, compare with the processor, and capture once more in the same process.
include("capture.jl")
Capture.capture(ARGS...)
include("replay.jl")
Replay.check(first(ARGS))
Capture.capture(ARGS...)
