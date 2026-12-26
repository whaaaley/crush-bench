import { readFileSync, writeFileSync } from 'node:fs'
import type { Results, Row, Tool } from '../src/results.ts'

const isResults = (value: unknown): value is Results => typeof value === 'object' && value !== null && 'rows' in value && Array.isArray(value.rows)

const results: unknown = JSON.parse(readFileSync(new URL('../results.json', import.meta.url), 'utf8'))
if (!isResults(results)) throw new Error('results.json holds no rows, so run the benchmark first.')

const labelWidth = 150
const barWidth = 520
const valueWidth = 170
const barHeight = 14
const barGap = 4
const groupGap = 16
const width = labelWidth + barWidth + valueWidth

const tools: { key: Tool; name: string; className: string }[] = [
  { key: 'stryker', name: `StrykerJS ${results.stryker}`, className: 'theirs' },
  { key: 'crush', name: `crush ${results.crush}`, className: 'ours' },
]

const rowOf = (workload: string, tool: Tool): Row => {
  const row = results.rows.find((candidate) => candidate.workload === workload && candidate.tool === tool)
  if (!row) throw new Error(`results.json has no ${tool} row for ${workload}.`)

  return row
}

// A step's name shows inside its segment only where it fits, at about 6.5 pixels a character plus padding.
const fitsLabel = (name: string, length: number): boolean => name.length * 6.5 + 12 <= length

const workloadNames = [...new Set(results.rows.map(({ workload }) => workload))]
const parts: string[] = []
let y = 40

// The legend names each tool's color once, above the bars.
for (const [index, { name, className }] of tools.entries()) {
  const x = index * 200
  parts.push(`<rect x="${x}" y="${y - 11}" width="12" height="12" rx="2" class="${className}"/>`)
  parts.push(`<text x="${x + 18}" y="${y}" class="label">${name}</text>`)
}

y += 22
parts.push(`<text x="0" y="${y}" class="note">Each bar is the fastest run split into its two steps, the second lighter: crush's record then judge, StrykerJS's initial test run then its mutant runs.</text>`)
y += 26
parts.push(`<text x="0" y="${y}" class="heading">Whole run per project, in seconds (shorter is faster)</text>`)
y += 12

// Each project's two bars share one scale, set by the longer run, so their lengths compare directly.
for (const workload of workloadNames) {
  const rows = tools.map(({ key }) => rowOf(workload, key))
  const largest = Math.max(...rows.map(({ fastest }) => fastest))
  const groupHeight = tools.length * barHeight + barGap
  const runtime = results.rows.find((row) => row.workload === workload)
  if (!runtime) throw new Error(`results.json has no row for ${workload}.`)
  parts.push(`<text x="0" y="${y + groupHeight / 2}" class="label">${workload}</text>`)
  parts.push(`<text x="0" y="${y + groupHeight / 2 + 14}" class="note">node ${runtime.node}, Vite+ ${runtime.vitePlus}</text>`)
  for (const [index, { className }] of tools.entries()) {
    const row = rows[index]
    if (!row) throw new Error(`results.json has no row for ${workload}.`)
    const top = y + index * (barHeight + barGap)
    let x = labelWidth
    for (const [stepIndex, { name, seconds }] of row.steps.entries()) {
      const length = Math.max(2, (seconds / largest) * barWidth)
      const segmentClass = stepIndex ? `${className} later` : className
      parts.push(`<rect x="${x.toFixed(1)}" y="${top}" width="${(length - 1).toFixed(1)}" height="${barHeight}" rx="3" class="${segmentClass}"/>`)
      if (fitsLabel(name, length)) parts.push(`<text x="${(x + 6).toFixed(1)}" y="${top + barHeight - 3.5}" class="${stepIndex ? 'step-later' : 'step'}">${name}</text>`)
      x += length
    }

    const split = row.steps.map(({ seconds }) => seconds.toFixed(1)).join(' + ')
    parts.push(`<text x="${width}" y="${top + barHeight - 3}" text-anchor="end" class="value">${split} = ${row.fastest.toFixed(1)} s</text>`)
  }

  y += groupHeight + groupGap
}

const title = 'crush compared with StrykerJS'
const subtitle = `Fastest of ${results.runs} runs, ${results.date}, ${results.cpu}`
// Mid-tone colors that read on both GitHub's light and dark backgrounds, each later step a solid light shade so its dark name reads on either.
const palette = Object.freeze({ text: '#6e7781', heading: '#8c959f', theirs: '#6e7781', ours: '#2f81f7', step: '#ffffff', stepLater: '#24292f', theirsLater: '#d0d7de', oursLater: '#a8cbfb' })
const style = [
  `.label, .value, .title, .heading, .note { font: 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  '.title { font-size: 14px; font-weight: 600 }',
  '.note { font-size: 10px }',
  `.step, .step-later { font: 10px ui-sans-serif, system-ui, sans-serif; fill: ${palette.step} }`,
  `.step-later { fill: ${palette.stepLater} }`,
  `.theirs.later { fill: ${palette.theirsLater} }`,
  `.ours.later { fill: ${palette.oursLater} }`,
  '.value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px }',
  `.heading { font-weight: 600; fill: ${palette.heading} }`,
  `.theirs { fill: ${palette.theirs} }`,
  `.ours { fill: ${palette.ours} }`,
].join(' ')

const svg = [
  // Only a viewBox, with no fixed width or height, so the chart scales to fill the page it sits on.
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y}" role="img" aria-label="${title}. ${subtitle}">`,
  `<style>${style}</style>`,
  `<text x="0" y="16" class="title">${title}</text>`,
  `<text x="${width}" y="16" text-anchor="end" class="label">${subtitle}</text>`,
  ...parts,
  '</svg>',
  '',
].join('\n')

writeFileSync(new URL('../results.svg', import.meta.url), svg)
console.log(`wrote results.svg for ${workloadNames.length} projects`)
