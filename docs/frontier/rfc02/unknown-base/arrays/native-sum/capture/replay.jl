# Compare the listings with the processor. This is a second interpreter, on its own reading of the mnemonics: it follows the instructions,
# adds real numbers in the order that comes out, and compares with sum(A) as Julia runs it. It isn't the meaning that the proofs use.
module Replay
using Random

# A tag for each region of memory. The data starts at byte 0.
const HEADER, GCBASE, BLEND, ZEROS, KERNEL, FRAME = -256, -512, -768, -1024, -1280, -1536
const tags = Dict("@blend"=>BLEND, "@zeros"=>ZEROS, "@kernel"=>KERNEL)
const aliases = Dict("edi"=>"rdi", "esi"=>"rsi", "ecx"=>"rcx", "eax"=>"rax",
                     "edx"=>"rdx", "dl"=>"rdx", "r9d"=>"r9", "r10d"=>"r10")
const opcodes = Set(Symbol.(split("""
    nop push pop mov movabs lea sub add xor inc sar cmp test and not cmovle call ret
    ja jae jb je jge jl jle jmp jne movsd vmovsd movupd movapd vmovapd vblendpd
    vbroadcastsd vextractf128 shufpd vshufpd unpckhpd xorps vxorps vzeroupper
    addsd vaddsd addpd vaddpd
""")))

struct Operand
    reg::Symbol
    index::Symbol
    scale::Int
    disp::Int
    mask::Int
    mem::Bool
    cells::Int
end
function operand(s)
    if occursin('[', s)
        m = match(r"\[(r\w+)(?: \+ (8\*)?(r\w+))?(?: ([-+]) (\d+))?\]$", s)
        @assert m !== nothing
        a, scale, b, sign, d = m.captures
        return Operand(Symbol(a), isnothing(b) ? :zero : Symbol(b), isnothing(scale) ? 1 : 8,
                       isnothing(d) ? 0 : parse(Int, sign*d), -1, true, 0)
    end
    w = startswith(s, "ymm") ? 4 : startswith(s, "xmm") ? 2 : 0
    k = haskey(tags, s) ? tags[s] : tryparse(Int, s)
    mask = s == "dl" ? 255 : haskey(aliases, s) ? 4294967295 : -1
    reg = isnothing(k) ? Symbol(replace(get(aliases, s, s), "ymm"=>"xmm")) : :zero
    Operand(reg, :zero, 0, something(k, 0), mask, false, w)
end

struct Program
    rows::Vector{Tuple{Symbol,Vector{Operand},Int}}
    visited::BitVector
end

function decode(file)
    rows = [split(line, '\t') for line in eachline(file)]
    labels = Dict("L" * row[1] => i for (i,row) in enumerate(rows))
    ops = map(rows) do row
        op = Symbol(row[3])
        op in opcodes || error("unsupported instruction $row")
        args = length(row) == 4 ? split(row[4], ", ") : String[]
        jump = startswith(row[3], 'j') ? labels[only(args)] : 0
        fields = op == :nop || jump != 0 ? Operand[] : operand.(args)
        (op, fields, jump)
    end
    Program(ops, falses(length(ops)))
end

# The leaves 1:N are the numbers of the vector, 0 is -0.0 and -1 is 0.0. An addition of whole registers gives one node for each cell.
const NEG, POS = 0, -1
const blank = (POS, POS, POS, POS)
const Cells = NTuple{4,Int}
struct Trace
    n::Int
    pairs::Vector{Tuple{Int,Int}}
    reads::Vector{Int}
end
function pair!(t, a, b)
    push!(t.pairs, (a,b))
    t.n + length(t.pairs)
end
function cell!(t, p, spill)
    @assert p % 8 == 0
    p == FRAME-48 && return spill
    p == BLEND && return POS
    (BLEND < p <= BLEND+24 || ZEROS <= p <= ZEROS+8) && return NEG
    @assert 0 <= p < 8*t.n
    i = p ÷ 8 + 1
    push!(t.reads, i)
    i
end

address(r,x) = (r[x.reg] + x.scale*r[x.index] + x.disp) & x.mask
function integer(r, x, n, last)
    p = address(r,x)
    x.mem || return p
    p == HEADER && return 0
    p == HEADER+16 && return n
    p == FRAME-40 && return last
    p in (GCBASE+16, GCBASE+48, GCBASE+64) && return p + 16
    error("unknown integer read $p")
end
function vector!(t, r, v, x, spill, count)
    x.mem || return v[x.reg]
    p = address(r,x)
    ntuple(i -> i <= count ? cell!(t,p+8*(i-1),spill) : POS, 4)
end

# The conditions of the jumps, from the last comparison. None depends on a number of the vector.
function branch(op, x, y)
    op == :jmp && return true
    op == :ja && return unsigned(x) > unsigned(y)
    op == :jae && return unsigned(x) >= unsigned(y)
    op == :jb && return unsigned(x) < unsigned(y)
    op == :je && return x == y
    op == :jne && return x != y
    op == :jge && return x >= y
    op == :jle && return x <= y
    op == :jl && return x < y
    error("unknown branch $op")
end

# Each call has its own frame. push, pop and vzeroupper do nothing here.
function execute!(t, code, kernel, first, stop, block, depth=0)
    @assert depth < 64
    r = Dict(:rdi=>HEADER, :rsp=>FRAME, :r13=>GCBASE, :zero=>0)
    if code === kernel
        r[:rsi], r[:rdx], r[:rcx] = first, stop, block
    end
    v = Dict{Symbol,Cells}()
    last, spill, x, y, pc = 0, 0, 0, 0, 1
    for _ in 1:(500 + 20*t.n)
        code.visited[pc] = true
        op, a, jump = code.rows[pc]
        pc += 1
        op in (:nop,:push,:pop,:vzeroupper) && continue
        op == :ret && return v[:xmm0][1]
        if jump != 0
            branch(op,x,y) && (pc = jump)
            continue
        end
        dst = a[1]
        d = dst.reg
        if op in (:mov,:movabs,:cmovle,:lea)
            op == :cmovle && x > y && continue
            val = op == :lea ? address(r,a[2]) : integer(r,a[2],t.n,last)
            if dst.mem
                @assert address(r,dst) == FRAME-40
                last = val
            else
                r[d] = val & dst.mask
            end
        elseif op in (:cmp,:test,:sub,:add,:and)
            x, y = address(r,dst), address(r,a[2])
            if op == :test
                x, y = x & y, 0
            elseif op != :cmp
                r[d] = (op == :sub ? x-y : op == :add ? x+y : x & y) & dst.mask
            end
        elseif op == :xor
            @assert d == a[2].reg
            r[d] = 0
        elseif op == :not
            r[d] = ~r[d]
        elseif op == :inc
            r[d] += 1
        elseif op == :sar
            r[d] >>= 1
        elseif op == :call
            @assert r[d] == KERNEL && r[:rdi] == HEADER
            result = execute!(t,kernel,kernel,r[:rsi],r[:rdx],r[:rcx],depth+1)
            v[:xmm0] = (result,POS,POS,POS)
        elseif op in (:movsd,:vmovsd,:movupd,:movapd,:vmovapd)
            if dst.mem
                @assert address(r,dst) == FRAME-48
                spill = v[a[2].reg][1]
            else
                width = op in (:movsd,:vmovsd) ? 1 : dst.cells
                v[d] = vector!(t,r,v,a[2],spill,width)
            end
        elseif op in (:xorps,:vxorps)
            @assert all(s -> s.reg == d, a)
            v[d] = blank
        elseif op == :vbroadcastsd
            v[d] = ntuple(_ -> cell!(t,address(r,a[2]),spill), 4)
        elseif op == :vblendpd
            b = v[a[2].reg]
            c = vector!(t,r,v,a[3],spill,4)
            v[d] = ntuple(i -> isodd(a[4].disp >> (i-1)) ? c[i] : b[i], 4)
        elseif op == :vextractf128
            @assert a[3].disp == 1
            b = v[a[2].reg]
            v[d] = (b[3],b[4],POS,POS)
        elseif op in (:shufpd,:vshufpd,:unpckhpd)
            b = v[a[op == :vshufpd ? 2 : 1].reg]
            c = vector!(t,r,v,a[op == :vshufpd ? 3 : 2],spill,2)
            bits = op == :unpckhpd ? 3 : a[end].disp
            v[d] = (b[1+(bits&1)], c[1+((bits>>1)&1)], POS, POS)
        elseif op in (:addsd,:vaddsd,:addpd,:vaddpd)
            width = op in (:addsd,:vaddsd) ? 1 : dst.cells
            b = v[a[end-1].reg]
            c = vector!(t,r,v,a[end],spill,width)
            v[d] = ntuple(i -> i <= width ? pair!(t,b[i],c[i]) : b[i], 4)
        else
            error("unhandled instruction $op")
        end
    end
    error("did not return")
end

# Each number of the range is read once, and is once in the answer. Write the tree, with the operands in their order.
function validate(t, root, indices, io)
    @assert sort(t.reads) == indices
    live = Int[]
    todo = [root]
    while !isempty(todo)
        p = pop!(todo)
        if p > t.n
            l, r = t.pairs[p-t.n]
            print(io, '(')
            push!(todo, -3, r, -2, l)
        elseif p > 0
            push!(live,p)
            print(io,p-1)
        else
            p == POS && @assert isempty(indices)
            print(io, p == NEG ? 'z' : p == POS ? 'p' : p == -2 ? ',' : ')')
        end
    end
    @assert sort(live) == indices
end

function evaluate(t, root, input)
    vals = Vector{Float64}(undef, t.n + length(t.pairs) + 2)
    vals[1], vals[2] = 0.0, -0.0
    copyto!(vals, 3, input, 1, t.n)
    for (k,(x,y)) in enumerate(t.pairs)
        vals[t.n+k+2] = vals[x+2] + vals[y+2]
    end
    vals[root+2]
end

function trials(t, root, indices, public_call, rng)
    a = fill(NaN, t.n)
    b = view(a,indices)
    for trial in 1:10
        if trial == 1
            rand!(rng,b)
            b .= 2 .* b .- 1
        elseif trial == 2
            for i in eachindex(b)
                b[i] = reinterpret(Float64, rand(rng,UInt64))
            end
        elseif trial == 3
            fill!(b,-0.0)
        elseif trial == 4
            fill!(b,-0.0)
            isempty(b) || (b[end] = 0.0)
        elseif trial == 5
            fill!(b,1.0)
            isempty(b) || (b[1] = 0x1p53)
        elseif trial == 6
            for i in eachindex(b)
                b[i] = isodd(i) ? floatmax() : -floatmax()
            end
        elseif trial == 7
            fill!(b,nextfloat(0.0))
        elseif trial == 8
            fill!(b,Inf)
            length(b) >= 2 && (b[end] = -Inf)
        elseif trial == 9
            fill!(b,0.0)
            isempty(b) || (b[end] = reinterpret(Float64,0x7ff0000000000001))
        elseif trial == 10
            for i in eachindex(b)
                b[i] = ldexp(rand(rng)-0.5, rand(rng,-30:30))
            end
        end
        y = public_call ? Base.invokelatest(sum,a) :
            Base.invokelatest(Base.mapreduce_impl,identity,Base.add_sum,a,first(indices),last(indices),1024)
        z = evaluate(t,root,a)
        (reinterpret(UInt64,y) == reinterpret(UInt64,z) || (isnan(y) && isnan(z))) ||
            error("replay $public_call $indices $trial returned $z, hardware returned $y")
    end
    10
end

# The worst numbers for this tree, on the processor: 2^53 at a deepest leaf, and a 1 beside each addition above it. The height -1 is a
# -0.0 that the code adds.
function witness(t, root, expected)
    height = fill(-1, t.n + length(t.pairs))
    leaf = zeros(Int, length(height))
    for i in 1:t.n
        height[i], leaf[i] = 0, i
    end
    level(i) = i > 0 ? height[i] : -1
    for (k,(l,r)) in enumerate(t.pairs)
        a, b = level(l), level(r)
        height[t.n+k] = max(a,b) + (min(a,b) >= 0)
        if max(a,b) >= 0
            leaf[t.n+k] = leaf[a >= b ? l : r]
        end
    end
    @assert height[root] == expected
    input = fill(-0.0, t.n)
    p = root
    while p > t.n
        l, r = t.pairs[p-t.n]
        p, q = level(l) >= level(r) ? (l,r) : (r,l)
        level(q) >= 0 && (input[leaf[q]] = 1.0)
    end
    input[p] = 0x1p53
    @assert count(==(1.0), input) == expected
    result = Base.invokelatest(sum,input)
    @assert result == 0x1p53
    println("length=", t.n, " height=", expected, " lost=", expected, " on 2^53 and ", expected, " ones")
end

function check(dir)
    kernel = decode(joinpath(dir,"kernel.txt"))
    wrapper = decode(joinpath(dir,"sum.txt"))
    rng = Xoshiro(0xf10a7)
    selected = (1,2,3,5,6,9,10,15,16,17,18,21,31,32,33,66,1021,1024,1025,2049)
    open(joinpath(dir,"trees.txt"),"w") do io
        for public_call in (true,false)
            compared = 0
            for n in [0:1024; 1025; 2047; 2048; 2049; 4097]
                n == 0 && !public_call && continue
                offset = public_call ? 0 : 1 + n%16
                length_a = public_call ? n : n+offset+3
                indices = offset+1:offset+n
                t = Trace(length_a,Tuple{Int,Int}[],Int[])
                code = public_call ? wrapper : kernel
                root = execute!(t,code,kernel,first(indices),last(indices),1024)
                emit = public_call && n in selected
                emit && print(io,n," ")
                validate(t,root,indices,emit ? io : devnull)
                emit && println(io)
                if public_call && n in (1024,1025)
                    wide = length(kernel.rows) == 119
                    witness(t,root,n == 1024 ? (wide ? 76 : 260) : (wide ? 46 : 134))
                end
                compared += trials(t,root,indices,public_call,rng)
            end
            println(public_call ? "sum" : "offset kernel", " comparisons=", compared)
        end
    end
    for p in (wrapper,kernel)
        @assert all(p.visited[1:end-1]) && !p.visited[end] && p.rows[end][1] == :nop
        println("visited ", count(p.visited), "/", length(p.rows), " rows, skipped trailing nop")
    end
end
end
