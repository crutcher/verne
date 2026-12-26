# Exercise the same two processes as yardstick.py. Run with the rc1 command in README.md.
using Test
include("setup.jl")
include("export.jl")
const yardstick = normpath(@__DIR__, "..", "..", "yardstick")
const julia = `$(Base.julia_cmd()) --startup-file=no --threads=1`

function split_script(source)
    xs = Meta.parseall(source).args
    prefix = ScriptSetup.take!(xs, @__DIR__)
    prefix, filter(x -> !(x isa LineNumberNode), xs)
end

@testset "A native report larger than a pipe" begin
    mktempdir() do dir
        file = joinpath(dir, "long.jl")
        write(file, "t001() = print(repeat(\"a\", 1 << 20))")
        wrote = (fill(UInt8('a'), 1 << 20), UInt8[])
        said, bytes = Export.alone(file)["t001"]
        @test said == Export.ending((false, nothing), wrote) && bytes == wrote
    end
end

@testset "The boundary is before the first ordinary statement" begin
    for s in ("using Base.MathConstants\nimport Core: Type\nprintln(pi)",
              "println(1)\nusing Test", "include(filename)", "if enabled\nusing Test\nend")
        @test isempty(first(split_script(s)))
    end
    prefix, rest = split_script("import Base: +\nusing Test\nprintln(1)\ninclude(\"late.jl\")")
    @test length(prefix) == 2
    @test rest == [:(println(1)), :(include("late.jl"))]
    @test split_script("using Printf; println(7)") == ([:(using Printf)], [:(println(7))])
    @test_throws ErrorException ScriptSetup.load([:(println("a line of output"))])
    @test_throws ErrorException ScriptSetup.load([:(println(stderr, "a warning"))])
    @test_throws ErrorException ScriptSetup.load([:(error("setup failed"))])
end

# A Printf macro embeds a package reference in the lowered statement. The helper
# and module have to be present in the exporter's world as well as the lowerer's.
function trial(dir, source)
    input, data, file = joinpath.(dir, ("source.jl", "data.jls", "Case.jl"))
    write(input, source)
    run(pipeline(`$julia $(joinpath(yardstick, "lower.jl")) $input $data`, stdout = devnull))
    write(file, replace(read(joinpath(yardstick, "wrapped.jl"), String), "@PATH@" => repr(data), "@DOCS@" => "false"))
    output = read(`$julia $(joinpath(@__DIR__, "export.jl")) --batch $file $dir`, String)
    output, read(joinpath(dir, "CaseImage.antt"), String)
end

@testset "Loading scripts" begin
    mktempdir() do dir
        write(joinpath(dir, "helper.jl"), "twice(x) = x+x\nunused() = 99\n")
        out, image = trial(dir, """
            using Test, Printf
            include("helper.jl")
            module Result
                import ..twice
                answer() = twice(21)
            end
            println(@sprintf("%d", Result.answer()))
            """)
        @test occursin("1 calls, 0 throws, 0 programs left out", out)
        @test occursin("52 ∷ 50 ∷ 10 ∷ []", image)
        @test occursin("Loaded by Julia before the run: module Result", image)
        @test occursin("twice‹", image)
        @test !occursin("unused‹", image)
        out, image = trial(dir, """
            using Test
            import .Main.MissingHelper: value
            """)
        @test occursin("0 calls, 1 throws, 0 programs left out", out)
        @test occursin("threw UndefVarError", image)
        @test !occursin("Loaded by Julia before the run: import", image)
        withenv("UNTIL_UNWRITTEN" => "1") do
            _, image = trial(dir, """
                module Inventory
                    export x
                    x = 1
                end
                names(Inventory)
                names(Inventory, all = true)
                """)
            @test occursin("public names of Main.Inventory", image)
            @test occursin("the toy stopped at jl_module_names", image)
            # The toy answers `Any` for a function that the script made. What it has written by the cut is wrong, so there is no image
            asks = "f = x -> 2x\nprintln(Core.Compiler.return_type(f, Tuple{Int}))\nnames(Main; all = true)\n"
            out, _ = trial(dir, asks)
            @test occursin("not judged: the toy writes (\"Any\\n\", \"\") and stops at jl_module_names, and rc1", out)
            out, image = trial(dir, replace(asks, "f, " => "+, ", "{Int}" => "{Int,Int}"))
            @test occursin("the toy stopped at jl_module_names", image)
        end
        out, _ = trial(dir, """
            module State
                const data = [1]
            end
            push!(State.data, 2)
            """)
        @test occursin("it changes a global from setup", out)
    end
end
