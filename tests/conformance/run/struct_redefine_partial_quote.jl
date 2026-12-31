struct Quoted
    x
    Quoted(x) = new(x)
end
before = Quoted
struct Quoted
    x
    function Quoted(x)
        quote
            new()
        end
        new(x)
    end
end
println(before === Quoted)
