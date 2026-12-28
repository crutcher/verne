# Inspect installed code in the same Julia process as the calls.
include("../../native-sum/capture/capture.jl")
include("sum8.jl")

function bodies()
    a = zeros(8192)
    @assert precompile(sum8,(Vector{Float64},))
    Dict("sum8" => Capture.installed(sum8,(a,),(112,)),
        "node" => Capture.installed(Sum8.node,(a,0,8192),(384,)),
        "ordered" => Capture.installed(Sum8.ordered,(a,0,1024),(144,160)),
        "lanes8" => Capture.installed(Sum8.lanes,(a,Sum8.cuts8(0,8192),Val(8),1024),(448,624)),
        "lanes4" => Capture.installed(Sum8.lanes,(a,Sum8.cuts4(0,4096),Val(4),1024),(208,416)))
end

function listing(code,name)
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
                if name in ("sum8","packed16") && !occursin("offset",args)
                    Capture.literal(addr,[0x7ff8000000000000])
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
    @assert refs == (name=="packed16" ? ["slab","nan","sum8"] : name=="sum8" ? ["node","nan"] : name=="node" ?
        ["node","ordered","lanes8","lanes4"] : String[])
    String(take!(io))
end

function capture(dir,expected,tiles=false)
    @assert Sys.islinux() && Sys.ARCH == :x86_64 && VERSION == v"1.14.0-rc2"
    @assert Base.JLOptions().opt_level == 2
    mkpath(dir)
    code = bodies()
    if tiles
        @assert precompile(packed16,(Vector{Float64},))
        a = zeros(16384)
        code["packed16"] = Capture.installed(packed16,(a,),(144,))
        code["slab"] = Capture.installed(Packed.slab,(a,0),(640,))
    end
    for name in sort!(collect(keys(code)))
        text = listing(code,name)
        if expected !== nothing
            @assert text == read(joinpath(expected,name*".txt"),String)
        end
        write(joinpath(dir,name*".txt"),text)
        println(name," ",length(code[name].bytes)," bytes, ",count(==('\n'),text)," instructions")
    end
    Dict(k=>v.origin for (k,v) in code)
end
