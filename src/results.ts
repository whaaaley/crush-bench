export type Tool = 'crush' | 'stryker'

export type Step = { name: string; seconds: number }

export type Row = { workload: string; node: string; vitePlus: string; tool: Tool; seconds: number[]; fastest: number; steps: Step[] }

export type Results = { date: string; crush: string; stryker: string; cpu: string; runs: number; rows: Row[] }
