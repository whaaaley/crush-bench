import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isTimed, type Results, type Row, type Tool } from './results.ts'
import { crushVersion, strykerVersion, workloads } from './workloads.ts'

const runsText = process.env['BENCH_RUNS'] ?? '3'
const runs = Number(runsText)
// hyperfine times each command at least twice.
if (!Number.isSafeInteger(runs) || runs < 2) throw new Error(`BENCH_RUNS must be a whole number of at least 2, not ${runsText}.`)

// The clones sit outside this repository, since each project installs with its own pnpm, which this workspace's would override.
// A fresh private folder per run, so no other user can plant a path the bench then clears or writes through.
const workRoot = mkdtempSync(join(tmpdir(), 'crush-bench-'))
const run = (cwd: string, command: string, args: string[]): string => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
// Matches the local vite-plus line of `vp --version`, capturing the version after its `v`.
const vitePlusVersionPattern = /^\s*vite-plus\s+v(\S+)/m

// A fresh clone of a repository at its pinned commit, installed from its own lockfile.
const clone = (repo: string, commit: string, name: string): string => {
  const cwd = join(workRoot, name)
  run(workRoot, 'git', ['clone', '--quiet', repo, name])
  run(cwd, 'git', ['checkout', '--quiet', commit])
  run(cwd, 'vp', ['install', '--frozen-lockfile'])

  return cwd
}

// crush's whole run is a record then a judge, and StrykerJS's is one `stryker run`; `saved` is what each leaves behind, which goes before every run.
const commandOf: Record<Tool, (reporter: string) => { command: string; saved: string }> = {
  crush: (reporter) => {
    const phaseOf = (phase: string): string => `vp test --config crush.config.ts --run --mode ${phase} --project ${phase} --reporter ${reporter}`
    return { command: `${phaseOf('record')} && ${phaseOf('judge')}`, saved: '.crush' }
  },
  stryker: () => ({ command: 'vp exec stryker run', saved: 'reports' }),
}

// The seconds each run took, from hyperfine's own export. It stops at the first run that fails.
const secondsOf = (cwd: string, tool: Tool, reporter: string, name: string): number[] => {
  const { command, saved } = commandOf[tool](reporter)
  const timesPath = join(workRoot, 'times', `${name}.json`)
  const logPath = join(workRoot, 'logs', `${name}.log`)
  const args = ['--runs', String(runs), '--prepare', `rm -rf ${saved}`, '--output', logPath, '--export-json', timesPath, '--command-name', name, command]
  execFileSync('hyperfine', args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] })
  const timed: unknown = JSON.parse(readFileSync(timesPath, 'utf8'))
  if (!isTimed(timed)) throw new Error(`${timesPath} holds no times.`)

  return timed.results.flatMap(({ times }) => times)
}

for (const folder of ['logs', 'times']) mkdirSync(join(workRoot, folder))
console.log(`working in ${workRoot}`)
const crush = clone('https://github.com/whaaaley/crush', `v${crushVersion}`, 'linked-crush')
const rows: Row[] = []
for (const { name, repo, commit, reporter, add } of workloads) {
  const cwd = clone(repo, commit, name)
  run(cwd, 'vp', ['add', '-D', ...add.map((arg) => arg.replace('CRUSH', crush))])
  cpSync(fileURLToPath(new URL(`../workloads/${name}`, import.meta.url)), cwd, { recursive: true })
  // The runtime is read the way the timed commands run, through vp in the project, since a vp nested in this run keeps this run's Node.
  const node = run(cwd, 'vp', ['exec', 'node', '--version']).trim()
  const [, vitePlus] = vitePlusVersionPattern.exec(run(cwd, 'vp', ['--version'])) ?? []
  if (!vitePlus) throw new Error(`vp --version in ${name} names no local vite-plus.`)
  for (const tool of ['crush', 'stryker'] as const) {
    const seconds = secondsOf(cwd, tool, reporter, `${name}-${tool}`)
    rows.push({ workload: name, node, vitePlus, tool, seconds, fastest: Math.min(...seconds) })
  }
}

const [cpu] = cpus()
const results: Results = { date: Temporal.Now.plainDateISO().toString(), crush: crushVersion, stryker: strykerVersion, cpu: cpu ? cpu.model : 'unknown', runs, rows }
writeFileSync(new URL('../results.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`)
