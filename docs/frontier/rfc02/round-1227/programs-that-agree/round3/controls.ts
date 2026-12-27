import { line, raw } from "./driver";

// Unchanged assertions behind the derived laws. Run these as plain
// assertions so the first failure aborts the replay before counting.
const part = (file: string, start: number, end = start) =>
  raw(file).split("\n").slice(start-1, end).join("\n").replaceAll("@test ", "@assert ");
const types = "strings/types";
const search = "strings/search";

export const controls = `
using Test: GenericString
function controls()
    ${part("subarray",602,604)}
    ${part("strings/annotated",156)}
    ${part("strings/stringview",45,46)}
    ${part("strings/stringview",237)}
    ${part("strings/stringview",615,619)}
    ${part("strings/basic",273,279)}
    ${part("strings/basic",711,719)}
    ${line(types,285).replace('@testset "reverseind" ','')}
        ${part(types,286,292)}
            end
        end
    end
    end
    ${part(search,4)}
    for str in [astr, GenericString(astr)]
        ${part(search,50)}
    end
    ${part(search,66)}
    ${part(search,86)}
    ${part(search,398)}
    ${part("iterators",15)}
    ${part("iterators",814)}
    for itr in ("∀ϵ>0", "")
        ${part("iterators",821,823)}
    end
    println("original assertions passed")
end
controls()
`;
