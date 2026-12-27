// The fixture and the normal form come through the original readers.
// Keep code references in the same order as the evaluator's Graph.
import {writeFileSync} from "node:fs"
import {Graph} from "../../one-evaluator/graph"
import {generate} from "../../all-by-script/driver/generate"

if (process.argv[2]) {
    const graph = new Graph()
    const root = graph.codeId(process.argv[2])
    const words = [BigInt(graph.code.length)]
    for (const node of graph.code) for (const n of node.split(" ")) words.push(BigInt(n))
    words.push(BigInt(root))
    writeFileSync(process.argv[3], new BigUint64Array(words))
} else {
    writeFileSync(import.meta.dir+"/src/codec.rt",generate())
}
