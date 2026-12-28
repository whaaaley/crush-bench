export type Workload = { name: string; repo: string; commit: string; reporter: string; add: string[] }

// Both tools are pinned, so the chart names versions anyone can check out.
export const crushVersion = '0.3.15'
export const strykerVersion = '10.1.1'

const stryker = [`@stryker-mutator/core@${strykerVersion}`, `@stryker-mutator/vitest-runner@${strykerVersion}`]

// The crush workload times crush on its own code, at the version every workload runs.
export const workloads: Workload[] = [
  {
    name: 'hono',
    repo: 'https://github.com/honojs/hono',
    commit: '676c8f80fcafc49e6e74c847a8f0d9c44cc7faee',
    reporter: '@whaaaley/crush/reporter',
    add: ['-w', 'link:CRUSH', ...stryker],
  },
  {
    name: 'crush',
    repo: 'https://github.com/whaaaley/crush',
    commit: `v${crushVersion}`,
    reporter: './src/judge/edges/completion.reporter.ts',
    add: stryker,
  },
]
