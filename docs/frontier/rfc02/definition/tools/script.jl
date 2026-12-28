# Run a generated script wrapper in a module with no binding in Main.
# Deleting Export and Prelude from Main would still reserve their slots
# ahead of the user's names. The native comparison needs the same isolation.
let driver = Module(:Driver)
    Base.include(driver, joinpath(@__DIR__, "export.jl"))
    exporter = Base.invokelatest(getglobal, driver, :Export)
    Base.invokelatest(Base.invokelatest(getglobal, exporter, :main), ARGS...)
end
