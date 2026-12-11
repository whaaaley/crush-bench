export type Workload = { name: string; repo: string; commit: string; reporter: string; add: string[] }

const stryker = ['@stryker-mutator/core@10.1.1', '@stryker-mutator/vitest-runner@10.1.1']

// The crush workload is the checkout beside this one at its current commit, so it times the crush under test on its own code.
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
    repo: 'CRUSH',
    commit: 'HEAD',
    reporter: './src/judge/edges/completion.reporter.ts',
    add: stryker,
  },
]
