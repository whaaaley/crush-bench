import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, cpSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Results, Row, Step, Tool } from './results.ts'
import { workloads } from './workloads.ts'

const runsText = process.env['BENCH_RUNS'] ?? '3'
const runs = Number(runsText)
if (!Number.isSafeInteger(runs) || runs < 1) throw new Error(`BENCH_RUNS must be a positive whole number, not ${runsText}.`)

const crush = fileURLToPath(new URL('../../crush', import.meta.url))
// The clones sit outside this repository, since each project installs with its own pnpm, which this workspace's would override.
// A fresh private folder per run, so no other user can plant a path the bench then clears or writes through.
const workRoot = mkdtempSync(join(tmpdir(), 'crush-bench-'))
const run = (cwd: string, command: string, args: string[]): string => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
// Matches the local vite-plus line of `vp --version`, capturing the version after its `v`.
const vitePlusVersionPattern = /^\s*vite-plus\s+v(\S+)/m

const crushCommit = run(crush, 'git', ['rev-parse', '--short', 'HEAD']).trim()

// Each workload is a fresh clone at its pinned commit, with crush linked and StrykerJS added, and the configs from workloads/<name> copied in.
const prepare = (name: string, repo: string, commit: string, add: string[]): string => {
  const cwd = `${workRoot}/${name}`
  run(workRoot, 'git', ['clone', '--quiet', repo.replace('CRUSH', crush), name])
  run(cwd, 'git', ['checkout', '--quiet', commit])
  run(cwd, 'vp', ['install', '--frozen-lockfile'])
  run(cwd, 'vp', ['add', '-D', ...add.map((arg) => arg.replace('CRUSH', crush))])
  cpSync(fileURLToPath(new URL(`../workloads/${name}`, import.meta.url)), cwd, { recursive: true })

  return cwd
}

// Each timed run writes its output to its own log under the work folder's logs, so a long report neither fills a buffer nor is lost.
const secondsOf = (cwd: string, command: string, args: string[], log: string): number => {
  const fd = openSync(`${workRoot}/logs/${log}.log`, 'wx')
  using _file = { [Symbol.dispose]: (): void => closeSync(fd) }
  const started = performance.now()
  execFileSync(command, args, { cwd, stdio: ['ignore', fd, fd] })

  return (performance.now() - started) / 1000
}

// Matches the line StrykerJS prints once its initial test run passes, where its mutant runs begin.
const initialRunDonePattern = /Initial test run succeeded/

type SplitInput = { cwd: string; command: string; args: string[]; log: string; split: RegExp }

// One process timed in two steps, split at the moment its output first matches the split pattern.
const splitSecondsOf = async ({ cwd, command, args, log, split }: SplitInput): Promise<[number, number]> => {
  const fd = openSync(`${workRoot}/logs/${log}.log`, 'wx')
  using _file = { [Symbol.dispose]: (): void => closeSync(fd) }
  const started = performance.now()
  let splitAt: number | null = null
  // A match can straddle two chunks, so the pattern is tested against the tail of everything read so far.
  let tail = ''
  const handleData = (chunk: Buffer): void => {
    writeSync(fd, chunk)
    if (splitAt !== null) return
    tail = (tail + chunk.toString()).slice(-4096)
    if (split.test(tail)) splitAt = performance.now()
  }
  const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', handleData)
  child.stderr.on('data', handleData)
  const closed: unknown[] = await once(child, 'close')
  const code = closed[0]
  const ended = performance.now()
  if (code !== 0) throw new Error(`${command} ${args.join(' ')} exited ${String(code)}; see ${log}.log.`)
  if (splitAt === null) throw new Error(`${command} ${args.join(' ')} never printed ${String(split)}; see ${log}.log.`)

  return [(splitAt - started) / 1000, (ended - splitAt) / 1000]
}

// crush's whole run is a record then a judge, and StrykerJS's is one `stryker run`, split where its mutant runs begin; each starts from no saved output.
const timed: Record<Tool, (cwd: string, reporter: string, log: string) => Step[] | Promise<Step[]>> = {
  crush: (cwd, reporter, log) => {
    rmSync(`${cwd}/.crush`, { recursive: true, force: true })
    const record = secondsOf(cwd, 'vp', ['test', '--config', 'crush.config.ts', '--run', '--mode', 'record', '--project', 'record', '--reporter', reporter], `${log}-record`)
    const judge = secondsOf(cwd, 'vp', ['test', '--config', 'crush.config.ts', '--run', '--mode', 'judge', '--project', 'judge', '--reporter', reporter], `${log}-judge`)

    return [
      { name: 'record', seconds: record },
      { name: 'judge', seconds: judge },
    ]
  },
  stryker: async (cwd, _reporter, log) => {
    rmSync(`${cwd}/reports`, { recursive: true, force: true })
    const [initial, mutants] = await splitSecondsOf({ cwd, command: 'vp', args: ['exec', 'stryker', 'run'], log, split: initialRunDonePattern })

    return [
      { name: 'initial test run', seconds: initial },
      { name: 'mutant runs', seconds: mutants },
    ]
  },
}

mkdirSync(`${workRoot}/logs`)
console.log(`working in ${workRoot}`)
const rows: Row[] = []
for (const { name, repo, commit, reporter, add } of workloads) {
  const cwd = prepare(name, repo, commit, add)
  // The runtime is read the way the timed commands run, through vp in the project, since a vp nested in this run keeps this run's Node.
  const node = run(cwd, 'vp', ['exec', 'node', '--version']).trim()
  const [, vitePlus] = vitePlusVersionPattern.exec(run(cwd, 'vp', ['--version'])) ?? []
  if (!vitePlus) throw new Error(`vp --version in ${name} names no local vite-plus.`)
  for (const tool of ['crush', 'stryker'] as const) {
    const timings: Step[][] = []
    // oxlint-disable-next-line no-await-in-loop -- runs share one machine, so each must finish before the next is timed
    for (let index = 0; index < runs; index++) timings.push(await timed[tool](cwd, reporter, `${name}-${tool}-${index + 1}`))
    const seconds = timings.map((steps) => steps.reduce((total, step) => total + step.seconds, 0))
    const fastest = Math.min(...seconds)
    const steps = timings[seconds.indexOf(fastest)] ?? []
    rows.push({ workload: name, node, vitePlus, tool, seconds, fastest, steps })
    console.log(`${name} ${tool} on node ${node}, Vite+ ${vitePlus}: ${seconds.map((value) => value.toFixed(2)).join(', ')} s, fastest ${fastest.toFixed(2)} s`)
  }
}

const [cpu] = cpus()
const results: Results = { date: Temporal.Now.plainDateISO().toString(), crush: crushCommit, stryker: '10.1.1', cpu: cpu ? cpu.model : 'unknown', runs, rows }
writeFileSync(new URL('../results.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`)
