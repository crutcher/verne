# Keep diagnostics on failure. A successful proof check is always cold.
# The normalizer may use the checker's usual module cache.
function invoke_checker(cmd)
    log = IOBuffer()
    try
        text = read(pipeline(cmd; stderr=log), String)
        return text, String(take!(log))
    catch
        print(stderr, String(take!(log)))
        rethrow()
    end
end

function check(src)
    flush(stdout)
    text, diagnostics = invoke_checker(`$antt check $flags --no-cache $src`)
    for line in split(text * diagnostics, '\n')
        (occursin("checked together", line) || occursin("warning:", line)) && println(line)
    end
end

normal(file, name) = first(invoke_checker(`$antt nf $flags --whole $file $name`))
