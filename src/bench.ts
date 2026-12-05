import { execFileSync } from 'node:child_process'
import { closeSync, cpSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Results, Row, Tool } from './results.ts'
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

// crush's whole run is a record then a judge, and StrykerJS's is one `stryker run`; each starts from no saved output.
const timed: Record<Tool, (cwd: string, reporter: string, log: string) => number> = {
  crush: (cwd, reporter, log) => {
    rmSync(`${cwd}/.crush`, { recursive: true, force: true })
    const record = secondsOf(cwd, 'vp', ['test', '--config', 'crush.config.ts', '--run', '--mode', 'record', '--project', 'record', '--reporter', reporter], `${log}-record`)

    return record + secondsOf(cwd, 'vp', ['test', '--config', 'crush.config.ts', '--run', '--mode', 'judge', '--project', 'judge', '--reporter', reporter], `${log}-judge`)
  },
  stryker: (cwd, _reporter, log) => {
    rmSync(`${cwd}/reports`, { recursive: true, force: true })

    return secondsOf(cwd, 'vp', ['exec', 'stryker', 'run'], log)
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
    const seconds: number[] = []
    for (let index = 0; index < runs; index++) seconds.push(timed[tool](cwd, reporter, `${name}-${tool}-${index + 1}`))
    const fastest = Math.min(...seconds)
    rows.push({ workload: name, node, vitePlus, tool, seconds, fastest })
    console.log(`${name} ${tool} on node ${node}, Vite+ ${vitePlus}: ${seconds.map((value) => value.toFixed(2)).join(', ')} s, fastest ${fastest.toFixed(2)} s`)
  }
}

const [cpu] = cpus()
const results: Results = { date: Temporal.Now.plainDateISO().toString(), crush: crushCommit, stryker: '10.1.1', cpu: cpu ? cpu.model : 'unknown', runs, rows }
writeFileSync(new URL('../results.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`)
