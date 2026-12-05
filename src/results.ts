export type Tool = 'crush' | 'stryker'

export type Row = { workload: string; node: string; vitePlus: string; tool: Tool; seconds: number[]; fastest: number }

export type Results = { date: string; crush: string; stryker: string; cpu: string; runs: number; rows: Row[] }
