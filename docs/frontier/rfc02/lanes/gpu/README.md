# The translated loops as PTX

`ptx.jl` prints the same graph that the block engine's program is made from (`tr/lower.jl`) as PTX. A lane is a turn of the outermost loop and runs as ordinary scalar code, inner loops and all. `run.jl` puts it in Julia's code at the same place as the block engine.

- **Taken:** loops whose turns don't need each other, but for counters and running sums, and which don't read an array that they write. The host adds up the sums in Julia's order.
- **Errors:** a lane that fails or leaves notes itself with an atomic minimum. The first one, by lane, is Julia's.
- **One pass:** lanes store at once. If an event is found, the lanes after it run again and put back what was there before. Their stores go where they went the first time, since the loop doesn't read what it writes.
- A nest that isn't taken runs on the block engine. `check.jl` prints where each nest ran.

From this folder, `./all.sh set/set.jl` compares with Julia; `time.jl` gives times. Needs rc1 and an NVIDIA GPU.
