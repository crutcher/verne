// Read a closed normal form printed by AnTT. The input consists of records,
// pairs, constructor applications, lists and naturals. Keep naturals as text.
export function normal(s:string):any {
    const tokens=s.match(/\[\]|[(){};,=∷]|[^\s(){};,=∷]+/gu)!;
    let i=0;
    function take(x:string) {
        if(tokens[i]!==x) return false;
        ++i;
        return true;
    }
    function expect(x:string) {
        if (!take(x)) throw Error("expected "+x+" near "+tokens.slice(i-6,i+5).join(" "));
    }
    function atom():any {
        if (take("[]")) return [];
        if (take("(")) {
            const parts=[value()];
            while (take(",")) parts.push(value());
            expect(")");
            return parts.length>1 ? parts : parts[0];
        }
        if (take("record")) {
            expect("{");
            const fields=[];
            do {
                ++i;
                expect("=");
                fields.push(value());
            } while(take(";"));
            expect("}");
            return fields;
        }
        const x=tokens[i++]!;
        if (/^\d+$/.test(x)) return x;
        if (!/^[\p{L}_]/u.test(x)) throw Error("expected constructor near "+x);
        return [x.split(".").at(-1)!];
    }
    function application():any {
        const head=atom();
        while (i<tokens.length && !["∷",";",",","}",")"].includes(tokens[i]!)) head.push(atom());
        return head;
    }
    function value():any {
        const first=application();
        if (!take("∷")) return first;
        const list=[first];
        while (tokens[i+1]==="∷" || !take("[]")) {
            list.push(application());
            expect("∷");
        }
        return list;
    }
    const result=value();
    if (i!==tokens.length) throw Error("trailing tokens after result");
    return result;
}
