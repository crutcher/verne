# syntax_treeform: proof ledger

What `syntax_treeform` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `syntax_treeform.project` | `project` is `specs.project`: the tree that JuliaSyntax's `SyntaxNode` shows of nodes in postorder over a source, or none if they aren't one tree | proved: `project` | |
| `syntax_treeform.passes` | `passes` is `specs.passes`: a parse test passes when the source's validated parse, projected, is there and well formed, the tree its `.tree` text reads to is there, both fit, and they are written alike | proved: `passes` | `syntax_treeform.project`, `treeform.well_formed` |
| `syntax_treeform.pair_writes` | a passing parse test's two trees, the source's projected parse and the tree its `.tree` text reads to, are written alike, both fit, and the projected one is well formed | proved: `passes-writes` | `syntax_treeform.passes` |
| `syntax_treeform.pair_parses` | a passing parse test's source parses to one tree | proved: `passes-parses` | `syntax_treeform.passes` |
| `syntax_treeform.pair_reads` | a passing parse test's `.tree` text reads | proved: `passes-reads` | `syntax_treeform.passes` |
| `syntax_treeform.pair_same` | a passing parse test's two trees are one tree | proved: `passes-same` | `syntax_treeform.pair_writes`, `treeform.write-read`, `treeform.write-injective` |
| `syntax_treeform.pair` | a passing parse test's source parses to the tree its `.tree` text reads to: `read false T ≡ Ok (u, rest)` gives `parsed d s ≡ some u` | proved: `passes-tree` | `syntax_treeform.pair_same`, `syntax_treeform.pair_parses` |
| `syntax_treeform.source` | `source::source` is `Source.source`: Julia source for a tree no deeper than `MAX_DEPTH`, at jtree.ts's canonical layout (no layout drawn), or none if it has a form or an operator the printer doesn't know, or a part out of its place | proved: `source` | |
| `syntax_treeform.source_julia` | the printer's source is jtree.ts's for the same tree (up to indentation), JuliaSyntax reads it back as the tree printed, leaf kinds and all, and so does Verne's parser (`passes`), on generated programs | checked: `tools/typescript/src/jtree_check.ts` | `syntax_treeform.source`, `syntax_treeform.passes` |
| `syntax_treeform.head_text` | `head_text` is `specs.head_text`: a head with the suffixes of its flags, as `untokenize(head)` writes them | proved: `head_text` | |
| `syntax_treeform.number_text` | `number_text` is `Number.number_text`: a number literal's leaf, `repr` of its value (integers, and `Float64` through base's `print_float`) | proved: `number_text` | |
| `syntax_treeform.leaf_text` | a string's, a character's and a name's leaf are `string_text`, `char_text` and `name_text`: `repr` of `syntax`'s decoded value, or `✘` where it has none | proved: `leaf_text` | |
| `syntax_treeform.error_head` | `error_head` is `specs.error_head`: whether a head's kind is an error | proved: `error_head` | |
| `syntax_treeform.julia` | the spec is JuliaSyntax's: on the parse corpus, each parse test passes, the source's projected parse being the `.tree` that `tree.jl` wrote, but the known differences, which are listed by cause | checked: `parses_as_julia` | `syntax_treeform.passes` |
| `syntax_treeform.programs` | small programs project as `tree.jl` gives them under Julia 1.14.0-rc1, each head suffix is written as `untokenize` writes it, nodes that aren't one tree give none, numbers show as JuliaSyntax shows them, strings, commands and characters with escapes project as `tree.jl` gives them, parse tests pass and fail as they should, and trees print as jtree.ts prints them and parse back, or have no source | checked: `projects_programs_as_julia_does`, `writes_each_flag`, `refuses_what_is_no_tree`, `shows_numbers_as_julia_does`, `passes_parse_tests`, `prints_source_as_jtree_does`, `refuses_what_has_no_source` and `bounds_the_printer_depth` | `syntax_treeform.project`, `syntax_treeform.head_text`, `syntax_treeform.number_text`, `syntax_treeform.source` |
| `syntax_treeform.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a test); a caller's proof uses both | proved: `marks` | |
