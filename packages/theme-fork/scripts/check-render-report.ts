/*
Even a successful Vitest exit can include skipped tests or a filtered suite. Require
all the files and at least the comparisons in the requested matrix before recording a pass.
*/
import { globSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  FULL_VIEWS, STANDARD_VIEWS, getMuiCases, getPaletteCases, getRenderCases, getViews,
} from '../tests-render/matrix.ts'

const [suite, path] = process.argv.slice(2)
const report = JSON.parse(readFileSync(path, 'utf8'))
const preact10 = suite === 'test:render:preact10'
const expected = preact10
  ? ['tests-render/preact.test.tsx']
  : globSync('tests-render/**/*.test.{ts,tsx}').filter((file) => statSync(file).isFile())

if (!report.success || !report.numTotalTests || report.numPassedTests !== report.numTotalTests ||
  report.numFailedTests || report.numPendingTests || report.numTodoTests) {
  throw new Error(`${suite} must pass every test. Remove skips, todos and test filters before verifying.`)
}

const passed = new Set<string>()
for (const file of report.testResults) {
  if (file.status === 'passed' && file.assertionResults.length) {
    passed.add(resolve(file.name))
  }
}
for (const file of expected) {
  if (!passed.has(resolve(file))) {
    throw new Error(`${suite} did not run ${file}`)
  }
}

// A smoke run can pass every file while rendering only a handful of forks.
const size = preact10 ? 'classic' : 'full'
let comparisons = 0
for (const item of getRenderCases(size)) {
  if (!preact10 || item.framework === 'preact') {
    comparisons += getViews(item, size).length
  }
}
if (!preact10) {
  for (const item of getMuiCases(size)) {
    comparisons += item.scheduler ? FULL_VIEWS.length : STANDARD_VIEWS.length
  }
  comparisons += getPaletteCases(size).length
}
if (report.numPassedTests < comparisons) {
  throw new Error(`${suite} needs at least ${comparisons} comparisons. Only ${report.numPassedTests} tests ran.`)
}
