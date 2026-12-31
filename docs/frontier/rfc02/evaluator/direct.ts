// The image describes the wrapped program. A direct run has separate evidence
// for the script's streams and process status. Keep both checks.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { worldless, type Judged, type Said } from "./answer";

export type Verdict = { verdict: string; reason: string };

// Both the archive (images/) and yardstick.py (project/src/) keep rc1/
// beside the input directory. Look only inside this collection.
export function collection(folder: string) {
  return [folder, dirname(folder), ...(folder.endsWith("/project/src") ? [dirname(dirname(folder))] : [])];
}

type Run = { out: Buffer; err: Buffer; status: number };
function bytes(x: unknown): Buffer {
  if (!Array.isArray(x) || !x.every(n => Number.isInteger(n) && n >= 0 && n <= 255))
    throw Error("invalid byte list");
  return Buffer.from(x);
}

function run(x: { status: number; out: unknown; err?: string; err_bytes?: unknown }): Run {
  if (!Number.isInteger(x.status) || x.status < 0 || x.status > 255) throw Error("no Julia exit status");
  // Older records have only the decoded stderr. A replacement character
  // could stand for any invalid byte sequence.
  if (x.err_bytes === undefined && (typeof x.err !== "string" || x.err.includes("\uFFFD")))
    throw Error("no lossless stderr");
  return { out: bytes(x.out), err: x.err_bytes === undefined ? Buffer.from(x.err!) : bytes(x.err_bytes), status: x.status };
}

export function reference(dirs: string[], id: string) {
  return dirs.map(d => join(d, id + ".json")).find(f => existsSync(f));
}

export function compareDirect(image: Judged, s: Said, file?: string): Verdict {
  const unavailable = (why: string) => ({
    verdict: image.verdict === "right" ? "not compared" : image.verdict,
    reason: [image.reason, "not compared with rc1 (" + why + ")"].filter(Boolean).join(", "),
  });
  if (!file) return unavailable("no direct runs");
  let a: Run, b: Run;
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(data) || data.length !== 2) throw Error("expected two runs");
    a = run(data[0]);
    b = run(data[1]);
  } catch (e) { return unavailable((e as Error).message); }

  // An unfinished run can only promise a prefix. Both streams must
  // belong to the same direct run.
  if (s.end.startsWith("some (stops ") || s.code === 3) {
    if ([a, b].some(r => worldless(r.out).startsWith(worldless(s.out)) && worldless(r.err).startsWith(worldless(s.err)))) return image;
    return { verdict: "differs", reason: "different stream prefix from rc1, " + image.reason };
  }
  if (s.code === 0) return image;
  const unstable = a.status !== b.status || !a.out.equals(b.out) || !a.err.equals(b.err);
  const exit = s.end.match(/^some \(exits (\d+)\)$/), uncaught = s.end.startsWith("some (uncaught ");
  const status = exit ? Number(BigInt(exit[1]!) % 256n) : uncaught ? 1 : s.end.startsWith("some (returned ") ? 0 : undefined;
  if (status === undefined) return unavailable("unknown ending");
  // Julia prints its diagnostic between the script and its exit hooks.
  // Remove only that record. The image checks the exception separately.
  const why: string[] = [];
  let err = a.err;
  if (uncaught) {
    const start = err.lastIndexOf("ERROR: LoadError: ");
    const location = err.indexOf("\nin expression starting at ", start);
    const end = err.indexOf(10, location + 1);
    if (start < 0 || location < 0 || end < 0) why.push("expected Julia's uncaught error diagnostic");
    else err = Buffer.concat([err.subarray(0, start), err.subarray(end + 1)]);
  }
  if (a.status === b.status && a.status !== status) why.push("status " + status + ", rc1 " + a.status);
  for (const [name, got, expected] of [["stdout", s.out, a.out], ["stderr", s.err, err]] as const) {
    if (got.equals(expected) || worldless(got) === worldless(expected) || (name === "stdout" ? !a.out.equals(b.out) : !a.err.equals(b.err))) continue;
    let k = 0;
    while (k < got.length && got[k] === expected[k]) k++;
    const near = (x: Buffer) => JSON.stringify(x.subarray(k, k + 60).toString());
    why.push(name + " at byte " + k + " " + near(got) + ", rc1 " + near(expected));
  }
  // Varying bytes never excuse a mismatch on the other stream or a
  // consistently different exit status.
  if (unstable && !why.length) return { verdict: "chance", reason: "the two direct rc1 runs differ" };
  if (!why.length) return image.verdict === "right" ? image :
    { verdict: image.verdict, reason: "direct streams and status agree, wrapper check failed: " + image.reason };
  return { verdict: "differs", reason: why.join(", ") + (image.verdict === "right" ? " (matches wrapper)" : "") };
}
