import { defineConfig } from 'vite-plus'
import { judgeProject, recordProject } from './src/judge/edges/plugin.ts'

const include = ['src/utils/ast.test.ts']
const entries = ['src/utils/ast.ts']
const options = { root: import.meta.dirname, include, entries, jsx: false, steps: false }

export default defineConfig(({ mode }) => ({
  test: { projects: [mode === 'record' ? recordProject(options) : judgeProject(options)] },
}))
