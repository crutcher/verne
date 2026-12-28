# Inspect installed code in the same Julia process as the calls.
include("../native-sum/capture/capture.jl")
include("fixed_sum.jl")

function bodies(T)
    a=zeros(T,1025)
    @assert precompile(fixed_sum,(Vector{T},))
    code = Dict("short"=>Capture.installed(fixed_sum,(a,),(464,480,560,736)),
         "fixed"=>Capture.installed(StableSum.general_sum,(a,),(96,112)),
         "chain"=>Capture.installed(StableSum.chain,(a,0,15),(144,160)),
         "node"=>Capture.installed(StableSum.node,(a,0,1025),(224,)),
         "rows"=>Capture.installed(StableSum.rows,(a,0,64),(240,272,320,464)))
    if StableSum.WIDE
        code["united"]=Capture.installed(StableSum.united,(a,0,513,512,512),(192,272))
        code["leftadd"]=Capture.installed(StableSum.leftadd,(one(T),a,0,512,513),(224,))
        code["both"]=Capture.installed(StableSum.both,(a,0,1025),(288,))
    end
    code
end
function listing(T,code,name)
    body = code[name]
    pc = 0
    io = IOBuffer()
    refs = String[]
    for m in eachmatch(r"(?m)^; ([0-9a-f]+): ([0-9a-f ]+)(?:#.*)?\n\t([^\n]+)", body.listing)
        @assert (body.origin + pc) % 65536 == parse(Int,m[1];base=16)
        bytes = hex2bytes(replace(m[2]," "=>""))
        next = pc + length(bytes)
        @assert bytes == body.bytes[pc+1:next]
        fields = split(strip(first(split(m[3],'#')));limit=2)
        op = fields[1]
        args = length(fields) == 1 ? "" : fields[2]
        hex = bytes2hex(bytes)
        if op == "movabs"
            @assert length(bytes) == 10
            addr = only(reinterpret(Int,bytes[3:10]))
            if addr != typemax(Int) && addr != 0x7ff0000000000001
                if name in ("fixed","short") && !occursin("offset",args)
                    if T == Float64
                        Capture.literal(addr,[0x7ff8000000000000])
                    else
                        Capture.mapped(addr,4,"r--p")
                        @assert unsafe_load(Ptr{UInt32}(addr)) == 0x7fc00000
                    end
                    label = "nan"
                else
                    label = only(k for (k,v) in code if v.origin == addr)
                end
                push!(refs,label)
                hex = hex[1:4] * "@" * label
                args = first(split(args,", ")) * ", @" * label
            end
        elseif startswith(op,"j")
            @assert length(bytes) in (2,5,6)
            delta = length(bytes)==2 ? reinterpret(Int8,last(bytes)) : only(reinterpret(Int32,bytes[end-3:end]))
            @assert args == "L" * string(next + delta)
        end
        print(io,pc,'\t',hex,'\t',op)
        isempty(args) || print(io,'\t',args)
        println(io)
        pc = next
    end
    @assert pc == length(body.bytes)
    expected = if name=="short"
        ["fixed","nan"]
    elseif name=="fixed"
        [StableSum.WIDE ? "both" : "node","nan"]
    elseif name=="both"
        ["united","leftadd","node","both","both"]
    elseif name=="node"
        ["node","chain","rows","chain"]
    else
        String[]
    end
    @assert refs == expected
    String(take!(io))
end
function capture(dir,expected)
    @assert VERSION == v"1.14.0-rc2" && Sys.ARCH == :x86_64 && Sys.islinux()
    @assert Base.JLOptions().opt_level == 2 && !StableSum.SMALL
    mkpath(dir)
    origins=Dict{String,Int}()
    for T in (Float64,Float32)
        code=bodies(T)
        for name in sort!(collect(keys(code)))
            text=listing(T,code,name)
            file=name*string(8sizeof(T))*".txt"
            if expected !== nothing
                @assert text==read(joinpath(expected,file),String)
            end
            write(joinpath(dir,file),text)
            origins[file]=code[name].origin
        end
    end
    origins
end
