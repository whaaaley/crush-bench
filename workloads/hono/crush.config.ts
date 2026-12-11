import { defineConfig } from 'vite-plus'
import { judgeProject, recordProject } from '@whaaaley/crush'

const include = ['src/utils/url.test.ts']
const entries = ['src/utils/url.ts']
const options = { root: import.meta.dirname, include, entries }

export default defineConfig(({ mode }) => ({
  test: { globals: true, projects: [mode === 'record' ? recordProject(options) : judgeProject(options)] },
}))
