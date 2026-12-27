import { readFileSync, writeFileSync } from 'node:fs'
import { isResults, type Row, type Tool } from '../src/results.ts'

const results: unknown = JSON.parse(readFileSync(new URL('../results.json', import.meta.url), 'utf8'))
if (!isResults(results)) throw new Error('results.json lacks something the chart shows, so run the benchmark first.')

// The sizes, spacing and colors of the charts in our Go tools, such as canon's.
const width = 720
const barX = 110
const barMax = 520
const barHeight = 14
const rowStep = 22
// Mid-tone colors that read on both GitHub's light and dark backgrounds.
const palette = Object.freeze({ text: '#6e7781', heading: '#8c959f', ours: '#2f81f7' })

const tools: { key: Tool; name: string; className: string }[] = [
  { key: 'crush', name: 'crush', className: 'ours' },
  { key: 'stryker', name: 'StrykerJS', className: 'theirs' },
]

const rowOf = (workload: string, tool: Tool): Row => {
  const row = results.rows.find((candidate) => candidate.workload === workload && candidate.tool === tool)
  if (!row) throw new Error(`results.json has no ${tool} row for ${workload}.`)

  return row
}

const workloadNames = [...new Set(results.rows.map(({ workload }) => workload))]
const parts: string[] = []
let y = 52

// Each project's two bars share one scale, set by the longer run, so their lengths compare directly.
for (const workload of workloadNames) {
  const rows = tools.map(({ key, name, className }) => ({ name, className, fastest: rowOf(workload, key).fastest }))
  const largest = Math.max(...rows.map(({ fastest }) => fastest))
  y += 26
  parts.push(`<text x="0" y="${y}" class="section">${workload}, one test file</text>`)
  y += 24
  parts.push(`<text x="0" y="${y}" class="heading">Time per whole run, in seconds (shorter is faster)</text>`)
  y += 8
  for (const { name, className, fastest } of rows) {
    const length = (fastest / largest) * barMax
    parts.push(`<text x="0" y="${y + 11}" class="label">${name}</text>`)
    parts.push(`<rect x="${barX}" y="${y}" width="${length.toFixed(1)}" height="${barHeight}" rx="3" class="${className}"/>`)
    parts.push(`<text x="${width}" y="${y + 11}" text-anchor="end" class="value">${fastest.toFixed(1)} s</text>`)
    y += rowStep
  }
}

const title = 'Crush compared with StrykerJS'
const subtitle = `Fastest of ${results.runs} runs, ${results.date}, ${results.cpu}`
const ours = `crush v${results.crush}`
const theirs = `StrykerJS ${results.stryker}`
const theirsX = 18 + 7 * ours.length + 24
const style = [
  `.label, .value, .title, .heading { font: 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  '.title { font-size: 14px; font-weight: 600 }',
  '.value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px }',
  `.heading { font-weight: 600; fill: ${palette.heading} }`,
  `.section { font: 600 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  `.theirs { fill: ${palette.heading}; fill-opacity: 0.6 }`,
  `.ours { fill: ${palette.ours} }`,
].join(' ')

const svg = [
  // Only a viewBox, with no fixed width or height, so the chart scales to fill the page it sits on.
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y + 10}" role="img" aria-label="${title}. ${subtitle}">`,
  `<style>${style}</style>`,
  `<text x="0" y="16" class="title">${title}</text>`,
  `<text x="${width}" y="16" text-anchor="end" class="label">${subtitle}</text>`,
  '<rect x="0" y="29" width="12" height="12" rx="2" class="ours"/>',
  `<text x="18" y="40" class="label">${ours}</text>`,
  `<rect x="${theirsX}" y="29" width="12" height="12" rx="2" class="theirs"/>`,
  `<text x="${theirsX + 18}" y="40" class="label">${theirs}</text>`,
  ...parts,
  '</svg>',
  '',
].join('\n')

writeFileSync(new URL('../results.svg', import.meta.url), svg)
console.log(`wrote results.svg for ${workloadNames.length} projects`)
