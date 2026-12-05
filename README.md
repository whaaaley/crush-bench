# crush-bench

Times [crush](https://github.com/whaaaley/crush) against [StrykerJS](https://github.com/stryker-mutator/stryker-js) on real projects, each tool's whole mutation run over the same sources and the same test file.

<img src="results.svg" width="100%" alt="Whole run per project, crush compared with StrykerJS">

## Run it

Clone this repository beside `crush`, then from this one:

```sh
(cd ../crush && vp install)
vp install
vp run bench
vp run chart
```

`vp run bench` writes `results.json`, and `vp run chart` draws `results.svg` from it.
`BENCH_RUNS` sets the number of runs, 3 by default.

## Workloads

From `src/workloads.ts`, each a fresh clone in the system temp folder's `crush-bench/`, outside this repository so each project installs with its own pnpm, with crush linked, StrykerJS added and the configs from its `workloads/` folder copied in:

- **hono:** hono at `676c8f8`, with the one test file `src/utils/url.test.ts`.
- **crush:** the crush checkout beside this one at its current commit, with the one test file `src/utils/ast.test.ts`.

## Results

Intel Core i7-8700K on 4 cores, crush `f3a5ace` and StrykerJS 10.1.1, measured 2026-12-05, times in seconds:

| Project | Runtime                   | crush runs          | StrykerJS runs      | crush fastest | StrykerJS fastest |
| ------- | ------------------------- | ------------------- | ------------------- | ------------: | ----------------: |
| hono    | Node 26.13.0, Vite+ 1.0.0 | 9.80, 10.48, 9.72   | 49.08, 53.58, 57.82 |          9.72 |             49.08 |
| crush   | Node 26.13.0, Vite+ 1.7.0 | 12.91, 13.59, 12.96 | 25.84, 27.84, 28.08 |         12.91 |             25.84 |

## Method

- **Same sources.** crush plans every source and judges what the test file reaches, and StrykerJS mutates every non-test source and runs only the tests covering each mutant.
- **Whole runs.** crush's run is a record then a judge; StrykerJS's is `stryker run` with its Vitest runner, per-test coverage, concurrency 4 and incremental runs off. Each starts with no saved output.
- **Fresh processes.** Every run is its own process, and the fastest of the runs counts.
- **One test file.** A whole hono suite under StrykerJS takes hours per run, so each project takes one test file.
- **Different changes.** crush removes branches as well as changing values, so the two tools judge different change sets, and the times compare whole runs, not the cost of each change.

## Setup notes

- StrykerJS finds its Vitest runner under pnpm only through `plugins` in `stryker.config.json`.
- On crush, `tsconfigFile` names a file that does not exist, since crush's TypeScript 7 has no `parseConfigFileTextToJson` for StrykerJS to read its `tsconfig.json` with, and its StrykerJS Vitest config is written through `vite-plus`.

## Project structure

- `src/`: `bench.ts`, which prepares each workload, times both tools and writes `results.json`; `workloads.ts`, the projects and their commits; and `results.ts`, the results' shape.
- `scripts/`: `chart.ts`, which draws `results.svg` from `results.json`.
- `workloads/`: each project's crush and StrykerJS configs.

## Testing instructions

- `vp run typecheck` checks types.
- `vp run lint` and `vp run check` check lint and formatting.

## License

[MIT](LICENSE).
