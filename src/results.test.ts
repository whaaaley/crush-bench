import { describe, expect, it } from 'vite-plus/test'
import { isResults, isTimed, rowOf } from './results.ts'

const row = { workload: 'hono', node: '26.13.0', vitePlus: '1.9.0', tool: 'crush', seconds: [5.1, 5.3], fastest: 5.1 }
const results = { date: '2026-12-26', crush: '0.3.15', stryker: '10.1.1', cpu: 'Apple M4', runs: 2, rows: [row] }

const without = (fields: object, name: string): object => Object.fromEntries(Object.entries(fields).filter(([field]) => field !== name))

// A value of the wrong kind for a field: a number where it holds text, a list or anything else, and text where it holds a number.
const wrongFor = (value: unknown): unknown => (typeof value === 'number' ? '5' : 5)

describe('isResults', () => {
  it('takes whole results, and rows of either tool', () => {
    expect(isResults(results)).toBe(true)
    expect(isResults({ ...results, rows: [row, { ...row, tool: 'stryker' }] })).toBe(true)
  })

  it.each(Object.entries(results))('refuses results whose %s is missing, null or of another kind', (name, value) => {
    expect(isResults(without(results, name))).toBe(false)
    expect(isResults({ ...results, [name]: null })).toBe(false)
    expect(isResults({ ...results, [name]: wrongFor(value) })).toBe(false)
  })

  it.each(Object.entries(row))('refuses a row whose %s is missing, null or of another kind', (name, value) => {
    expect(isResults({ ...results, rows: [row, without(row, name)] })).toBe(false)
    expect(isResults({ ...results, rows: [row, { ...row, [name]: null }] })).toBe(false)
    expect(isResults({ ...results, rows: [row, { ...row, [name]: wrongFor(value) }] })).toBe(false)
  })

  it('refuses a tool it does not know, a time that is no number and what is no object', () => {
    expect(isResults({ ...results, rows: [{ ...row, tool: 'other' }] })).toBe(false)
    expect(isResults({ ...results, rows: [{ ...row, seconds: [5.1, '5.3'] }] })).toBe(false)
    expect([null, 'text', []].map(isResults)).toEqual([false, false, false])
  })
})

describe('rowOf', () => {
  it('keeps every run and names the shortest as the fastest, wherever it stands', () => {
    const { seconds: _seconds, fastest: _fastest, ...subject } = row
    expect(rowOf({ ...subject, tool: 'crush' }, [6.98, 4.93, 5])).toEqual({ ...subject, seconds: [6.98, 4.93, 5], fastest: 4.93 })
  })
})

describe('isTimed', () => {
  it("takes hyperfine's runs", () => {
    expect(isTimed({ results: [{ command: 'crush', times: [5.1, 5.3] }] })).toBe(true)
  })

  it('refuses an export without results, without times or with a time that is no number', () => {
    expect([{}, { results: [{}] }, { results: [{ times: ['5.1'] }] }].map(isTimed)).toEqual([false, false, false])
  })
})
