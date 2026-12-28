// Compare three fresh processes. The driver sets `ans` since 2026-12-28; the scratch copy is the driver as it was, without the assignment.
import {strict as assert} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {scratch,execute,rc1,rc2,flags} from "../check-alone";

const driver = resolve("docs/frontier/rfc02/yardstick/show_inputs.jl");
const source = readFileSync(driver,"utf8");
const assignment = "\n                setglobal!(Base.MainInclude, :ans, value)";
assert.equal(source.split(assignment).length,2,"Check the current driver");
const before = join(scratch,"before.jl");
writeFileSync(before,source.replace(assignment,""));
const file = join(scratch,"session.in");
// Read the complete examples from the installed Julia. Each prompt in
// these two examples and each of its displayed answers occupies one line.
const scores = readFileSync(resolve("docs/frontier/rfc02/yardstick/table-repaired.tsv"),"utf8");
const examples = [
    {id:"D0331", label:"int-6", path:"int.jl", line:247, count:4, target:2, old:"Nothing", next:"UInt8"},
    {id:"D0856", label:"docs_basedocs-63", path:"docs/basedocs.jl", line:2598, count:3, target:1, old:"false", next:"true"}
];
for (const [bin, release] of [[rc1,"rc1"],[rc2,"rc2"]]) {
    const cmd = [bin,...flags,"-e",'@assert VERSION == v"1.14.0-'+release+'"'];
    const base = execute([...cmd,"-e",'print(abspath(Sys.BINDIR, Base.DATAROOTDIR, "julia", "base"))']);
    for (const e of examples) {
        assert(scores.includes(e.id+"\t"+e.label+"\tright\t"));
        const block = readFileSync(join(base,e.path),"utf8").split("\n").slice(e.line-1);
        assert.equal(block[0],"```jldoctest");
        const lines = block.slice(1,block.indexOf("```")).filter(Boolean);
        const prompts = lines.filter((_,i) => i%2 === 0).map(line => {
            assert(line.startsWith("julia> "));
            return line.slice(7);
        });
        const wanted = lines.filter((_,i) => i%2 === 1);
        assert.equal(prompts.length,e.count);
        assert.equal(wanted[e.target],e.next);
        // Also distinguish a wrong value from a new exception.
        if (e.id === "D0331") {
            prompts.push("3","2ans");
            wanted.push("3","6");
        }
        writeFileSync(file,prompts.join("\n\x01\n")+"\n");
        const show = (path:string) => execute([...cmd,"-e","include(popfirst!(ARGS))",path,file]);
        const old = show(before), repaired = show(driver);
        const interactive = execute([bin,...flags,"-i","--banner=no","--history-file=no","--color=no"],
            scratch,prompts.join("\n")+"\n");
        const previous = wanted.with(e.target,e.old);
        if (e.id === "D0331") {
            previous.pop();
            assert(old.startsWith(previous.join("\n")+"\nERROR: MethodError"));
        } else {
            assert.equal(old.trim(),previous.join("\n"));
        }
        assert.equal(repaired.trim(),wanted.join("\n"));
        assert.equal(interactive.trim(),repaired.trim());
        console.log(release,e.id,"driver",e.old,"saved answer and interactive",e.next);
    }
}
