# crush-bench

**How long crush takes to mutation-test a project, beside StrykerJS on the same one.**

Mutation testing changes a project's code in small ways and runs its tests against each change, to find the changes no test notices.
[Crush](https://github.com/whaaaley/crush) and [StrykerJS](https://github.com/stryker-mutator/stryker-js) both do that for TypeScript.
Here both run on the same projects with the same test file, and the chart shows each tool's fastest whole run per project.

<img src="results.svg" width="100%" alt="Whole run per project, crush compared with StrykerJS">

## Background

The benchmark is `src/bench.ts`, and the projects it runs on are in `src/workloads.ts`.
[Results](#results) has every time behind the chart, and [Method](#method) says how each was taken.

## Usage

You need Node, Vite+ (`vp`), git, [hyperfine](https://github.com/sharkdp/hyperfine), and network access, since the benchmark clones hono and crush from GitHub.
It runs every timed command on the same machine, one after another, so leave the machine otherwise idle while it runs.

1. Install this repository's dependencies with `vp install`.
2. Run `vp run bench`, which times both tools on each project and writes `results.json`.
3. Run `vp run chart`, which draws `results.svg` from `results.json`.

`BENCH_RUNS` sets how many times each tool runs on each project, 3 by default and at least 2, as `BENCH_RUNS=5 vp run bench`.
Each tool's output goes to a log in the `crush-bench-` work folder the benchmark prints at its start.

## Workloads

A workload is one project both tools run on, and `src/workloads.ts` lists them:

- **hono:** Hono at commit `676c8f8`, run with its one test file `src/utils/url.test.ts`.
- **crush:** crush 0.3.13, the same version both workloads are run with, run with its one test file `src/utils/ast.test.ts`.

For each workload the benchmark clones the project into a new private `crush-bench-` folder under the system temp folder, checks out the commit, installs it and adds StrykerJS.
Hono also gets a second clone of crush at that commit linked as a dependency, while the crush workload runs crush from its own cloned source.
It then copies in that workload's crush and StrykerJS configs from `workloads/<name>/`.
The clones sit outside this repository because each project installs with its own pnpm, which this repository's install would otherwise override.

## Results

These are the times in `results.json`, measured on 2026-12-26 on a MacBook with an Apple M2, with crush 0.3.13 and StrykerJS 10.1.1.
Each tool ran three times per project, and all times are in seconds.

| Project | Runtime                   | Crush runs       | Crush fastest | StrykerJS runs      | StrykerJS fastest |
| ------- | ------------------------- | ---------------- | ------------: | ------------------- | ----------------: |
| hono    | Node 26.13.0, Vite+ 1.0.0 | 6.98, 4.93, 5.00 |          4.93 | 21.83, 21.29, 21.47 |             21.29 |
| crush   | Node 26.13.0, Vite+ 1.9.0 | 5.65, 5.16, 5.22 |          5.16 | 9.83, 9.66, 9.75    |              9.66 |

## Takeaways

These follow from the [Results](#results) table:

- Crush's whole run is shorter than StrykerJS's on both projects, 4.3 times on hono and 1.9 times on crush itself.
- Crush's first run on hono, the first command timed, took 2 seconds longer than its other two, most likely because the machine had not read those files before. The fastest run leaves that out.
- StrykerJS's three runs on one project are within 0.6 seconds of one another.

## Method

Each tool's whole run is timed by [hyperfine](https://github.com/sharkdp/hyperfine), from no saved output to a finished report, and the fastest of its runs counts.
It runs the command through a shell, and leaves the shell's own start out of the time.

- **Sources:** both tools change TypeScript sources that are not tests, and judge them with the same test file. Crush leaves out declaration files, `*.config.ts` files, and anything in an `edges/` or `fixtures/` folder, along with `.tsx` files unless the project turns JSX on. StrykerJS mutates what each workload's `stryker.config.json` lists under `mutate`, which on crush includes those `edges/` and `fixtures/` files.
- **Tests per change:** Crush stops at the first test that catches a change, and StrykerJS runs only the tests that cover each mutant.
- **Crush's run:** a record, then a judge, each its own process, timed together as one command.
- **StrykerJS's run:** one `stryker run` with its Vitest runner, per-test coverage, 4 workers and incremental runs off.
- **Workers:** the runs in [Results](#results) had `VITEST_MAX_WORKERS=4` set, which caps the workers of every Vitest process at four.
- **Fresh processes:** every timed run is a new process, and hyperfine deletes the previous run's output before it starts timing, `.crush/` for crush and `reports/` for StrykerJS.
- **One Node:** `vp` started inside `vp run bench` keeps the benchmark's Node, so every project runs on that one, and the table in [Results](#results) names it.
- **One test file:** each project runs one test file, since StrykerJS takes hours on a whole hono suite.
- **Different changes:** Crush removes branches as well as changing values, so the two tools judge different sets of changes, and the times compare whole runs rather than the cost of each change.

## Setup notes

Two settings in the workload configs look odd but are needed:

- **`plugins` in `stryker.config.json`:** under pnpm, StrykerJS finds its Vitest runner only when the config names it there.
- **`tsconfigFile` on the crush workload:** it names a file that does not exist, because crush's TypeScript 7 lacks the `parseConfigFileTextToJson` function StrykerJS uses to read a `tsconfig.json`. That workload's StrykerJS Vitest config, `workloads/crush/stryker.vitest.config.ts`, imports from `vite-plus` for the same reason.

## Project structure

- `src/bench.ts`: prepares each workload, times both tools on it and writes `results.json`.
- `src/workloads.ts`: the projects the benchmark runs on, each with its repository, commit and crush reporter.
- `src/results.ts`: the shape of `results.json`.
- `scripts/chart.ts`: draws `results.svg` from `results.json`.
- `workloads/<name>/`: one folder per workload, holding the crush and StrykerJS configs copied into its clone.

## Testing instructions

These commands check its code, each run from the repository root:

- `vp run typecheck`: types, with `tsc`.
- `vp run lint`: lint, failing on any warning or unused disable comment.
- `scripts/check test`: the tests of `src/results.ts`, which works out each fastest time and refuses results that lack a field.
- `scripts/check cov`: the same tests with their coverage of everything in `src/`. `src/bench.ts` starts other programs and runs only in the benchmark itself, so it shows as not covered.
- `vp run check`: formatting and lint together, through `vp check`.

## Code style

- `vite.config.ts` sets the format and the lint rules, and takes the ones our projects share from `lint.shared.ts`.
- `.canon/canon.toml` names the shared rules on text and scripts, which are in `.canon-shared/`.

## License

Crush-bench is released under the [MIT license](LICENSE), copyright 2026 Dustin Dowell.
The projects it benchmarks are cloned at run time under their own licenses, and none of their code is kept in this repository.
