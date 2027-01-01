# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:6-6
MAGIC_ROUND_CONST(::Type{Float64}) = 6.755399441055744e15

#@ base/special/exp.jl:7-7
MAGIC_ROUND_CONST(::Type{Float32}) = 1.048576f7

#@ base/special/exp.jl:11-11
MAX_EXP(n::Val{2}, ::Type{Float32}) = 128.0f0

#@ base/special/exp.jl:12-12
MAX_EXP(n::Val{2}, ::Type{Float64}) = 1024.0

#@ base/special/exp.jl:13-13
MAX_EXP(n::Val{:ℯ}, ::Type{Float32}) = 88.72284f0

#@ base/special/exp.jl:14-14
MAX_EXP(n::Val{:ℯ}, ::Type{Float64}) = 709.7827128933841

#@ base/special/exp.jl:15-15
MAX_EXP(n::Val{10}, ::Type{Float32}) = 38.53184f0

#@ base/special/exp.jl:16-16
MAX_EXP(n::Val{10}, ::Type{Float64}) = 308.25471555991675

#@ base/special/exp.jl:19-19
MIN_EXP(n::Val{2}, ::Type{Float32}) = -150.0f0

#@ base/special/exp.jl:20-20
MIN_EXP(n::Val{2}, ::Type{Float64}) = -1075.0

#@ base/special/exp.jl:21-21
MIN_EXP(n::Val{:ℯ}, ::Type{Float32}) = -103.97208f0

#@ base/special/exp.jl:22-22
MIN_EXP(n::Val{:ℯ}, ::Type{Float64}) = -745.1332191019412

#@ base/special/exp.jl:23-23
MIN_EXP(n::Val{10}, ::Type{Float32}) = -45.1545f0

#@ base/special/exp.jl:24-24
MIN_EXP(n::Val{10}, ::Type{Float64}) = -323.60724533877976

#@ base/special/exp.jl:28-28
SUBNORM_EXP(n::Val{2}, ::Type{Float32}) = 126.00001f0

#@ base/special/exp.jl:29-29
SUBNORM_EXP(n::Val{2}, ::Type{Float64}) = 1022.0

#@ base/special/exp.jl:30-30
SUBNORM_EXP(n::Val{:ℯ}, ::Type{Float32}) = 87.33655f0

#@ base/special/exp.jl:31-31
SUBNORM_EXP(n::Val{:ℯ}, ::Type{Float64}) = 708.3964185322641

#@ base/special/exp.jl:32-32
SUBNORM_EXP(n::Val{10}, ::Type{Float32}) = 37.92978f0

#@ base/special/exp.jl:33-33
SUBNORM_EXP(n::Val{10}, ::Type{Float64}) = 307.6526555685887

#@ base/special/exp.jl:36-36
LogBo256INV(::Val{2}, ::Type{Float64}) = 256.0

#@ base/special/exp.jl:37-37
LogBo256INV(::Val{:ℯ}, ::Type{Float64}) = 369.3299304675746

#@ base/special/exp.jl:38-38
LogBo256INV(::Val{10}, ::Type{Float64}) = 850.4135922911647

#@ base/special/exp.jl:44-44
LogBo256U(::Val{2}, ::Type{Float64}) = -0.00390625

#@ base/special/exp.jl:45-45
LogBo256U(::Val{:ℯ}, ::Type{Float64}) = -0.002707606173999011

#@ base/special/exp.jl:46-46
LogBo256U(::Val{10}, ::Type{Float64}) = -0.0011758984204561784

#@ base/special/exp.jl:47-47
LogBo256L(::Val{2}, ::Type{Float64}) = 0.0

#@ base/special/exp.jl:48-48
LogBo256L(::Val{:ℯ}, ::Type{Float64}) = -6.327543041662719e-14

#@ base/special/exp.jl:49-49
LogBo256L(::Val{10}, ::Type{Float64}) = -1.0624811566412999e-13

#@ base/special/exp.jl:52-52
LogBINV(::Val{2}, ::Type{Float32}) = 1.0f0

#@ base/special/exp.jl:53-53
LogBINV(::Val{:ℯ}, ::Type{Float32}) = 1.442695f0

#@ base/special/exp.jl:54-54
LogBINV(::Val{10}, ::Type{Float32}) = 3.321928f0

#@ base/special/exp.jl:60-60
LogBU(::Val{2}, ::Type{Float32}) = -1.0f0

#@ base/special/exp.jl:61-61
LogBU(::Val{:ℯ}, ::Type{Float32}) = -0.69314575f0

#@ base/special/exp.jl:62-62
LogBU(::Val{10}, ::Type{Float32}) = -0.3010254f0

#@ base/special/exp.jl:63-63
LogBL(::Val{2}, ::Type{Float32}) = 0.0f0

#@ base/special/exp.jl:64-64
LogBL(::Val{:ℯ}, ::Type{Float32}) = -1.4286068f-6

#@ base/special/exp.jl:65-65
LogBL(::Val{10}, ::Type{Float32}) = -4.605039f-6

#@ base/special/exp.jl:68-68
LogB(::Val{2}, ::Type{Float16}) = -1.0f0

#@ base/special/exp.jl:69-69
LogB(::Val{:ℯ}, ::Type{Float16}) = -0.6931472f0

#@ base/special/exp.jl:70-70
LogB(::Val{10}, ::Type{Float16}) = -0.30103f0

#@ base/special/exp.jl:73-76
function expm1b_kernel(::Val{2}, x::Float64)
    return x * evalpoly(x, (0.6931471805599393, 0.24022650695910058,
                            0.05550411502333161, 0.009618129548366803))
end

#@ base/special/exp.jl:77-80
function expm1b_kernel(::Val{:ℯ}, x::Float64)
    return x * evalpoly(x, (0.9999999999999912, 0.4999999999999997,
                            0.1666666857598779, 0.04166666857598777))
end

#@ base/special/exp.jl:81-84
function expm1b_kernel(::Val{10}, x::Float64)
    return x * evalpoly(x, (2.3025850929940255, 2.6509490552391974,
                            2.034678825384765, 1.1712552025835192))
end

#@ base/special/exp.jl:86-90
function expb_kernel(::Val{2}, x::Float32)
    return evalpoly(x, (1.0f0, 0.6931472f0, 0.2402265f0,
                        0.05550411f0, 0.009618025f0,
                        0.0013333423f0, 0.00015469732f0, 1.5316464f-5))
end

#@ base/special/exp.jl:91-95
function expb_kernel(::Val{:ℯ}, x::Float32)
    return evalpoly(x, (1.0f0, 1.0f0, 0.5f0, 0.16666667f0,
                        0.041666217f0, 0.008333249f0,
                        0.001394858f0, 0.00019924171f0))
end

#@ base/special/exp.jl:96-100
function expb_kernel(::Val{10}, x::Float32)
    return evalpoly(x, (1.0f0, 2.3025851f0, 2.650949f0,
                        2.0346787f0, 1.1712426f0, 0.53937745f0,
                        0.20788547f0, 0.06837386f0))
end

#@ base/special/exp.jl:106-106
const JU_MASK = typemax(UInt64)>>12

#@ base/special/exp.jl:107-107
const JL_MASK = typemax(UInt64)>>8

#@ base/special/exp.jl:108-108
const JU_CONST = 0x3FF0000000000000

#@ base/special/exp.jl:109-109
const JL_CONST = 0x3C00000000000000
