# Keep the script wrapper out of Main, as in the yardstick.
let driver = ARGS[2] == "script" ? Module(:Driver) : Main
    Base.include(driver, ARGS[1])
    exporter = Base.invokelatest(getglobal, driver, :Export)
    Base.invokelatest(Base.invokelatest(getglobal, exporter, :main), "--batch", ARGS[3], pwd())
    Base.include(driver, joinpath(@__DIR__, "keys.jl"))
end
