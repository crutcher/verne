// What check.py removes when it starts, and what it leaves. bun test docs/frontier/rfc02/meaning/tools/check.test.ts
import { afterEach, beforeEach, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, lutimesSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

let top: string, own: string
const p = (...a: string[]) => join(top, ...a), here = (...a: string[]) => existsSync(p(...a)), then = (hours: number) => Date.now() / 1000 - hours * 3600
const file = (path: string, hours = 100, size = 1) => { mkdirSync(dirname(p(path)), { recursive: true }); writeFileSync(p(path), Buffer.alloc(size)); utimesSync(p(path), then(hours), then(hours)) }
const link = (to: string, path: string) => { symlinkSync(p(to), p(path)); lutimesSync(p(path), then(100), then(100)) }
const made = (folder: string, hours = 100) => { file(`${folder}/eval.contracts`, hours, 2 ** 20 + 1); file(`${folder}/eval.contracts.cache/A.oantt`, hours); file(`${folder}/eval.contracts.log`, hours) }
const whole = (folder: string) => here(folder, "eval.contracts") && here(folder, "eval.contracts.cache/A.oantt")
/** Nothing is built in this checkout, so the check ends with an error right after the cleaning. */
const check = () => { const r = Bun.spawnSync(["python3", join(import.meta.dir, "check.py"), "eval", "contracts"], { cwd: p("repo"), env: { ...process.env, VERNE_CHECKS: p("checks"), SIDE: "", NAME: "", OUT: "" } }); expect(r.stderr.toString()).toContain("eval.dev is missing") }
beforeEach(() => {
  top = realpathSync(mkdtempSync(join(tmpdir(), "check-"))); mkdirSync(p("repo/crates/verne/eval"), { recursive: true }); Bun.spawnSync(["git", "init", "-q"], { cwd: p("repo") })
  own = `checks/${createHash("sha256").update(p("repo")).digest("hex").slice(0, 12)}`
})
afterEach(() => rmSync(top, { recursive: true, force: true }))

test("compiled files of more than 12 hours ago go, here and in the folder of a SIDE; logs, fresh folders and other checkouts' stay", () => {
  made(own); made(own + "-b"); made(own + "-c"); file(own + "-c/eval.contracts.log", 1); made("checks/0123456789ab"); check()
  expect([own, own + "-b", own + "-c", "checks/0123456789ab"].map(whole)).toEqual([false, false, true, true]); expect(here(own, "eval.contracts.log")).toBe(true); expect(here(own, "eval.contracts.cache/A.oantt")).toBe(false)
})
test("nothing behind a link goes", () => {
  made(own); made("other"); link("other", own + "/other"); link("other/eval.contracts", own + "/linked.contracts"); made("whole"); link("whole", own + "-b"); check()
  expect([own, "other", "whole"].map(whole)).toEqual([false, true, true]); expect(here(own, "linked.contracts")).toBe(true); expect(here("whole/lock")).toBe(false)
})
test("a copy with -keep stays whole", () => { made(own); made(own + "-b"); made(own + "-keep"); made(own + "-b-keep"); check(); expect([own, own + "-b", own + "-keep", own + "-b-keep"].map(whole)).toEqual([false, false, true, true]) })
