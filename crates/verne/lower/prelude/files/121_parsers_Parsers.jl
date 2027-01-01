# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/parsers/Parsers.jl:25-27
struct ParseFailure
    kind::UInt8
end

#@ base/parsers/Parsers.jl:34-34
const INVALID = ParseFailure(0x00)

#@ base/parsers/Parsers.jl:42-42
const OVERFLOW = ParseFailure(0x01)

#@ base/parsers/Parsers.jl:50-50
const UNDERFLOW = ParseFailure(0x02)

#@ base/parsers/Parsers.jl:91-91
function parsevalue end
