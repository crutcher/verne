# A `catch` block runs in the world age of its `try` (#2877, #3140): a global the `try` made has no
# partition there, so reading it throws `UndefVarError`, which rc2 shows with the hint "The binding may be
# too new: running in world age N, while current world is M." Verne's error carries the read's version,
# as rc2's `ex.world` (`VarScope::TooNew`), and the hint names the current one as it is shown; rc2's
# numbers are its world counter's, which Verne keeps only up to a strictly increasing renaming, so once
# the stale handler is lifted they are answers to compare as such (#2877).
# Lifted by: #3140
begin
    try
        global g7 = 1
        error("stop")
    catch
        try
            println(g7)
        catch e
            showerror(stdout, e)
            println()
        end
    end
end
