# The message of the ArgumentError for an empty collection, by its place in the image World. It has to be the one that Julia gives.
let line = only(filter(l->occursin("reducing over an empty collection",l) && occursin("type = String;",l),readlines("src/World.antt")))
    bytes = [parse(UInt8,m[1]) for m in eachmatch(r"byte(\d+)",line)]
    text = try maximum(identity,Int64[]) catch e e.msg end
    pop!(bytes) == 0 && String(bytes) == text || error("another message")
    open("src/World.antt","a") do io
        println(io,"\nabbrev pub message : Val\nmessage = ref String (start ",match(r"\(start (\d+),",line)[1],")")
    end
end
