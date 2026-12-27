begin
    Core.eval(Main, :(first_value = 17))
    println(isdefined(Main, :first_value))
    @eval second_value = 23
    println(isdefined(Main, :first_value))
    println(isdefined(Main, :second_value))
end
