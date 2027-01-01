# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/operators.jl:1449-1457
function _in_tuple(x, @nospecialize(itr::Tuple), result = false)
    @inline
    isempty(itr) && return result
    v = (itr[1] == x)
    if v === true
        return true
    end
    return _in_tuple(x, tail(itr), result | v)
end

#@ base/operators.jl:1460-1460
in(x, itr::Any32) = invoke(in, Tuple{Any,Any}, x, itr)

#@ base/operators.jl:1462-1462
const ∈ = in

#@ base/operators.jl:1463-1463
∉(x, itr) = !∈(x, itr)

#@ base/operators.jl:1464-1464
∉(itr) = Fix2(∉, itr)

#@ base/operators.jl:1472-1472
∋(itr, x) = in(x, itr)

#@ base/operators.jl:1483-1483
∋(x) = Fix2(∋, x)

#@ base/operators.jl:1485-1485
∌(itr, x) = !∋(itr, x)

#@ base/operators.jl:1486-1486
∌(x) = Fix2(∌, x)
