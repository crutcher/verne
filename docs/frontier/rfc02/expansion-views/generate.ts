// Build each Julia term and its AnTT term together. No output or world
// transitions are computed here. The checker reduces predict in AnTT.
export type Program = { files: Map<string, string>, term: string, route: string };
type Form = { source: string, term: string };
type Head = { expr: string, term: string };

function fold(op: string, xs: string[]): string {
    return xs.reduceRight((b, a) => `(${op} ${a} ${b})`);
}

function quoted(x: Form): Head {
    return { expr: `:(${x.source})`, term: x.term };
}

function splice(xs: Head[]): Head {
    return {
        expr: `Expr(:toplevel${xs.map(x => ", " + x.expr).join("")})`,
        term: xs.length ? fold("top", xs.map(x => x.term)) : "empty",
    };
}

function unit(b: Form): Form {
    return { source: b.source, term: `(block ${b.term})` };
}

function group(xs: Form[]): Form {
    return {
        source: "begin\n" + xs.map(x => x.source).join("\n") + "\nend",
        term: fold("both", xs.map(x => x.term)),
    };
}

// Every random choice is from this single stream. No dependency on the
// version of a system random library or on a Julia run.
export function draw(seed: number, count: number): Program[] {
    let state = seed;
    function roll(n: number): number {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return (state >>> 0) % n;
    }

    function program(index: number): Program {
        const mod = "M" + index;
        const route = ["standard", "standard", "standard", "replace", "replace", "forward", "absent"][roll(7)];
        const files = new Map<string, string>();
        const macros: string[] = [];
        const handlers: string[] = [];
        let site = 1;

        function observe(): Form {
            const i = ++site;
            return {
                source: `println("see ${i} ", @pick(), " ", @stamp(), " ", P, " ", K)`,
                term: `(observe ${i})`,
            };
        }

        function file(i: number, forms: Form[]): string {
            // A marker at the start observes each file entry and checks its
            // destination. The directory for these paths is the active file's.
            files.set(`f${i}.jl`, [
                `nameof(@__MODULE__) === :${mod} || error("destination")`,
                `println("file ${i}")`,
                ...forms.map(x => x.source), "",
            ].join("\n"));
            return fold("top", forms.map(x => `(child ${x.term})`));
        }

        function update(i: number): Form[] {
            const forms = [{ source: `const K = ${i}`, term: `(defineK ${i})` }];
            if (roll(2)) forms.unshift({ source: "using .B: @pick, P", term: "selectB" });
            return forms;
        }

        // A method can replace the read with an eval, or forward the
        // original path. Only put real files on the reading routes.
        function call(depth: number): Form {
            const i = ++site;
            const name = route === "absent" || roll(2) ? "direct" : "alias";
            let body = "empty";
            if (route !== "absent") {
                const forms = update(i);
                if (depth && roll(2)) forms.push(turn(0));
                forms.push(unit(observe()));
                if (depth && roll(3) === 0) forms.push(unit(group([call(0), observe()])));
                if (route === "replace") {
                    const tree = splice(forms.map(quoted));
                    body = tree.term;
                    handlers.push(`    if path == "f${i}.jl"
        println("user ${i}")
        return Core.eval(${mod}, ${tree.expr})
    end`);
                } else {
                    body = file(i, forms);
                    if (route === "forward") handlers.push(`    if path == "f${i}.jl"
        println("user ${i}")
        return Base.include(${mod}, path)
    end`);
                }
            }
            return {
                source: `${name === "direct" ? "include" : "load"}("f${i}.jl")`,
                term: `(call ${name} ${route} ${i} ${body})`,
            };
        }

        function macro(effectDepth: number, head: Head, inBlock: boolean): Form {
            const i = ++site;
            const forms = update(i);
            if (effectDepth && roll(3) === 0) forms.push(turn(0));
            forms.push(unit(observe()));
            if (effectDepth && roll(4) === 0) forms.push(unit(group([call(0), observe()])));
            const tree = splice(forms.map(quoted));
            const load = roll(2);
            const effect = load ? `(readFile ${i} ${file(i, forms)})` : tree.term;
            const action = load ? `Base.include(__module__, "f${i}.jl")`
                                : `Core.eval(__module__, ${tree.expr})`;
            macros.push(`macro turn${i}()
    println("enter ${i} ", K)
    ${action}
    println("leave ${i} ", K)
    esc(${head.expr})
end`);
            return {
                source: `@turn${i}()`,
                term: `(${inBlock ? "during" : "expand"} ${i} ${effect} ${head.term})`,
            };
        }

        function block(depth: number): Form {
            const xs = [observe()];
            const n = 1 + roll(3);
            for (let j = 0; j < n; j++) {
                if (roll(4) === 0) xs.push(macro(0, quoted(observe()), true));
                else xs.push(call(depth));
                xs.push(observe());
            }
            if (roll(2)) xs.push(observe());
            return unit(group(xs));
        }

        function turn(depth: number): Form {
            const parts: Head[] = [];
            const n = roll(depth ? 5 : 3);
            for (let j = 0; j < n; j++) {
                switch (roll(depth ? 8 : 5)) {
                    case 0: parts.push(splice([])); break;
                    case 1: parts.push({ expr: "0", term: "literal" }); break;
                    case 2: parts.push(quoted(unit(group([observe(), observe()])))); break;
                    case 5: parts.push(quoted(turn(depth - 1))); break;
                    case 6: parts.push(quoted(block(0))); break;
                    case 7: parts.push({ expr: `:(module Side${++site} end)`, term: "(top literal literal)" }); break;
                    default: parts.push(quoted(unit(observe())));
                }
                if (roll(3) === 0) {
                    const nested = splice(parts.splice(0));
                    parts.push(nested);
                }
            }
            const head = parts.length === 1 && roll(2) ? parts[0] : splice(parts);
            return macro(depth, head, false);
        }

        // Force both an expansion and a block in every tree. Vary their
        // order, what the expansion returns and which driver owns them.
        const first = turn(2);
        const second = block(1);
        const forms = roll(3) ? [first, second] : [second, first];
        if (roll(2)) forms.splice(1, 0, turn(1));
        if (roll(6) === 0) forms.push({ source: "unused() = @absent 1", term: "missing" });
        forms.push(unit(observe()));
        let source = forms.map(x => x.source).join("\n");
        let term = fold("top", forms.map(x => x.term));
        if (roll(2)) {
            const i = ++site;
            term = `(readFile ${i} ${file(i, forms)})`;
            source = `Base.include(${mod}, "f${i}.jl")`;
        }
        const method = route === "replace" || route === "forward" ? `function include(path::String)
${handlers.join("\n")}
    error("unexpected path")
end\n` : "";
        files.set("main.jl", `${route === "standard" ? "module" : "baremodule"} ${mod}
using Base
module A
export @pick, P
macro pick()
    1
end
const P = 1
end
module B
macro pick()
    2
end
const P = 2
end
using .A
const K = 1
macro stamp()
    K
end
${method}${route === "absent" ? "" : "const load = include\n"}${macros.join("\n")}
${source}
end
`);
        return { term, files, route };
    }
    return Array.from({ length: count }, (_, i) => program(i + 1));
}
