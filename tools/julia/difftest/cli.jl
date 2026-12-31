# Operations of cli's driver, for oracle.jl: a syntax error's report, as JuliaSyntax renders it (#533).

include(joinpath(@__DIR__, "programs.jl"))

const JS = Base.JuliaSyntax


# The text of t's ParseError, as `showerror` writes it, the file named FILE, as hex bytes; `ok` if t
# parses with no error. Warnings alone raise nothing, as in `include`.
function showerror_of(t)
    try
        JS.parseall(JS.SyntaxNode, text_of(t); filename = "FILE", ignore_warnings = true)
        "ok"
    catch err
        err isa JS.ParseError || rethrow()
        bytes2hex(codeunits(sprint(showerror, err)))
    end
end

# What `julia FILE` writes to stderr for t, as hex bytes, when it ends in a ParseError: the error's
# text, the stack frame at the error node, and `in expression starting at`; `other` for any other ending.
function stderr_of(t)
    s = text_of(t)
    msg = try
        redirect_stdout(devnull) do
            include_string(Module(), s, "FILE")
        end
        return "other"
    catch err
        (err isa LoadError && err.error isa Meta.ParseError) || return "other"
        frame = match(r"@ FILE:(\d+):(\d+)", sprint(io -> Base.show_backtrace(io, catch_backtrace())))
        string("ERROR: LoadError: ", sprint(showerror, err.error), "\n",
            frame === nothing ? "" : "Stacktrace:\n [1] top-level scope\n   @ FILE:$(frame[1]):$(frame[2])\n",
            "in expression starting at FILE:", err.line, "\n")
    end
    bytes2hex(codeunits(msg))
end

# The path `julia FILE` opens and names for p (#487), Julia's `abspath`, with the working directory
# `/` then c's text, as hex bytes.
function abspath_of(c, p)
    cwd = "/" * text_of(c)
    q = text_of(p)
    bytes2hex(codeunits(isabspath(q) ? normpath(q) : normpath(joinpath(cwd, q))))
end

const OPS = Dict(
    # A statement under a live connection that fails some writes (#3852).
    "live" => piped,
    # A file's path, as Julia resolves it against the working directory.
    "abspath" => abspath_of,
    # The whole stderr of a run that ends in a syntax error (#533).
    "stderr" => stderr_of,
    # On text dense in what the report draws (tabs, wide characters, ranges over several lines).
    "showerror" => showerror_of,
    # On Julia-shaped text dense in diagnostics.
    "showerrorany" => showerror_of,
)
