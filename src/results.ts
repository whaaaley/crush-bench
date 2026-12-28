export type Tool = 'crush' | 'stryker'

export type Row = { workload: string; node: string; vitePlus: string; tool: Tool; seconds: number[]; fastest: number }

// A tool's row for one project, from the seconds each of its runs took.
export const rowOf = (subject: Omit<Row, 'seconds' | 'fastest'>, seconds: number[]): Row => ({ ...subject, seconds, fastest: Math.min(...seconds) })

export type Results = { date: string; crush: string; stryker: string; cpu: string; runs: number; rows: Row[] }

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string'
const isNumber = (value: unknown): value is number => typeof value === 'number'
const isListOf = <T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] => Array.isArray(value) && value.every(isItem)

const isRow = (value: unknown): value is Row =>
  isFields(value) && [value['workload'], value['node'], value['vitePlus']].every(isText) && (value['tool'] === 'crush' || value['tool'] === 'stryker') && isListOf(value['seconds'], isNumber) && isNumber(value['fastest'])

// Every field is checked, since the chart prints most of them as they are.
export const isResults = (value: unknown): value is Results => isFields(value) && [value['date'], value['crush'], value['stryker'], value['cpu']].every(isText) && isNumber(value['runs']) && isListOf(value['rows'], isRow)

// The part of hyperfine's JSON export the benchmark reads: each command's runs, in seconds.
export type Timed = { results: { times: number[] }[] }

const hasTimes = (value: unknown): value is Timed['results'][number] => isFields(value) && isListOf(value['times'], isNumber)

export const isTimed = (value: unknown): value is Timed => isFields(value) && isListOf(value['results'], hasTimes)
