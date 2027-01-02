function parse_error(s)
    try
        include_string(Main, s)
        :accepted
    catch e
        nameof(typeof(e isa LoadError ? e.error : e))
    end
end
println(parse_error("x = )"))
println(parse_error(")"))
