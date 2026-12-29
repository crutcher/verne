# Reports of errors at run time

Each program ends in an error at run time. Its `.err` file is all that `julia FILE` writes to stderr
(Julia 1.14.0-rc2, from `../regenerate.sh`), by the folder's default comparison modes, `paths frames`
([`../compare_defaults.txt`](../compare_defaults.txt), #1535): the program's path written `FILE`, and
the stack trace cut, from `Stacktrace:` to the line before `in expression starting at`, which Verne
doesn't write. A program's `# compare:` header names other modes (`tools/typescript/src/compare.ts`). `run_check`'s `reports_runtime_errors_as_julia` compares `verne FILE`'s stderr with it (#642).

`known_differences.txt` lists the reports Verne doesn't write yet, each with its issue.
