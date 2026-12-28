# Compare the code actually installed before and after exercising it.
include("live.jl")
using Random
using .Demo: bits, witness
@noinline direct(a) = fixed_sum(a)
@noinline indirect(a) = Base.invokelatest(fixed_sum,a)

function checkwords(a::Vector{T}) where T
    U = T === Float64 ? UInt64 : UInt32
    before = copy(reinterpret(U,a))
    x = bits(plain_sum(a))
    @assert x == bits(fixed_sum(a)) == bits(direct(a)) == bits(indirect(a))
    @assert x == bits(fixed_sum(identity,a)) == bits(fixed_sum(z for z in a))
    y = bits(plain_sum(abs.(a)))
    @assert y == bits(fixed_sum(abs,a)) == bits(fixed_sum(abs(z) for z in a))
    @assert y == bits(fixed_sum(abs(a[i]) for i in eachindex(a)))
    @assert before == reinterpret(U,a)
    x,y
end
# Fused arithmetic in the map itself can change the input words.
probe(x) = muladd(x,x,-(one(x)+2eps(one(x))))
function exercise(T,file)
    U = T === Float64 ? UInt64 : UInt32
    rng = Xoshiro(915)
    a = reshape(T.(1:66),3,22)
    @assert bits(fixed_sum(abs(x) for x in a)) == bits(plain_sum(vec(abs.(a))))
    @assert bits(fixed_sum(x for x in vec(a) if isodd(Int(x)))) == bits(plain_sum(T.(1:2:65)))
    x = T[nextfloat(one(T))]
    @assert bits(fixed_sum(probe,x)) == bits(fixed_sum(map(probe,x)))
    println(T," muladd map on nextfloat(1) returned ", fixed_sum(probe,x))
    odd = T[0,-0.0,nextfloat(zero(T)),prevfloat(zero(T)),floatmin(T),floatmax(T),
        -floatmax(T),Inf,-Inf,NaN,reinterpret(T,reinterpret(U,T(Inf))+one(U)),
        reinterpret(T,reinterpret(U,T(-Inf))+U(205))]
    count = 0
    open(file,"w") do io
        function run(a)
            x,y = checkwords(a)
            write(io,x,y)
            count+=1
        end
        for v in odd
            @assert bits(fixed_sum([v])) == bits(v)
            run([v])
            for n in (2,15,16,17,31,66,1024,1025,2049)
                a=fill(v,n)
                run(a)
                a[end]=T(-0.0)
                a[1]=one(T)
                run(a)
            end
        end
        for n in [0:2050; 4095;4096;4097;8193;16383;16384;16385;65537]
            run(randn(rng,T,n))
            run(collect(reinterpret(T,rand(rng,U,n))))
            run(rand(rng,odd,n))
        end
        # Shift the data pointer without breaking element alignment.
        for n in (16,32,47,130,1023,1024,1025,4099)
            a=randn(rng,T,n+16)
            GC.@preserve a for offset in 0:15
                run(unsafe_wrap(Vector{T},pointer(a,offset+1),n))
            end
        end
        run(witness(T))
        run(T[floatmax(T),floatmax(T),-floatmax(T)])
    end
    println(T," ",count," vectors checked, including 128 shifted buffers")
end

cpu,dir,order=ARGS
@assert cpu in ("x86-64","native") && order in ("direct","dynamic")
@assert !Base.get_zero_subnormals() && rounding(Float64)==RoundNearest
for T in (Float64,Float32)
    first = order=="direct" ? direct : indirect
    a=witness(T)
    @assert first(a) === one(T)
end
# A live entry is insufficient if a static caller bypasses it. Check
# the complete direct stub including its relocated MOVABS target.
function checked(dir,cpu)
    origins=capture(dir,cpu)
    for T in (Float64,Float32)
        a=witness(T)
        @assert direct(a) === one(T)
        stub=Capture.installed(direct,(a,),(32,))
        code=stub.bytes
        @assert code[1:17]==hex2bytes("554889e5498b4510488b4010488b0048b8")
        @assert only(reinterpret(Int,code[18:25]))==origins["short"*string(8sizeof(T))*".txt"]
        @assert code[26:end]==hex2bytes("ffd05dc30f1f00")
        origins["stub"*string(T)]=stub.origin
    end
    origins
end
old=checked(dir,cpu)
for T in (Float64,Float32)
    exercise(T,joinpath(dir,string(T)*".bin"))
end
@assert old==checked(dir,cpu)
println(order," first, ",cpu,". All captured bodies retained their bytes and addresses.")
