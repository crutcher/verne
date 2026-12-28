// Stop if the source no longer takes the same ASCII path.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {julia} from "../check-alone";
const specs = "crates/verne/eval/specs/";
const decoder = readFileSync(specs+"Chars.antt","utf8");
const classes = readFileSync(specs+"Classes.antt","utf8");
assert(decoder.includes("codepoint u = cond (ltb u (2 ^ 31)) (ok (u / 2 ^ 24))"));
assert(decoder.includes("category c = elim (codepoint c) [ | thrown e ↦ 31 | ok p ↦ cat.code p ]"));
for (const clause of [
    "category_in lo hi w = leb lo (ch.category w) && leb (ch.category w) hi",
    "is_letter w = category_in 1 5 w", "is_punct w = category_in 12 18 w"
]) assert(classes.includes(clause),clause);
julia(import.meta.dir,"cases.jl",undefined,[resolve("crates/util/unicode/src/category.rt")]);
