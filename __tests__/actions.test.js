import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  getBooleanInput,
  getInput,
  setFailed,
  setOutput,
  writeSummaryTable
} from '../src/actions.js'

let dir
const saved = {...process.env}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'go-version-action-'))
  process.env.GITHUB_OUTPUT = path.join(dir, 'output')
  process.env.GITHUB_STEP_SUMMARY = path.join(dir, 'summary')
  fs.writeFileSync(process.env.GITHUB_OUTPUT, '')
  fs.writeFileSync(process.env.GITHUB_STEP_SUMMARY, '')
})

afterEach(() => {
  process.env = {...saved}
  process.exitCode = undefined
  fs.rmSync(dir, {recursive: true, force: true})
})

test('getInput reads and trims INPUT_ variables', () => {
  process.env['INPUT_WORKING-DIRECTORY'] = '  ./foo  '
  expect(getInput('working-directory')).toEqual('./foo')
  expect(getInput('missing')).toEqual('')
})

test('getBooleanInput accepts YAML 1.2 booleans', () => {
  process.env.INPUT_A = 'True'
  process.env.INPUT_B = 'FALSE'
  process.env.INPUT_C = 'yes'
  expect(getBooleanInput('a')).toBe(true)
  expect(getBooleanInput('b')).toBe(false)
  expect(() => getBooleanInput('c')).toThrow(
    'Input does not meet YAML 1.2 "Core Schema" specification: c'
  )
})

test('setOutput writes heredoc blocks and stringifies arrays', () => {
  setOutput('latest', '1.27')
  setOutput('matrix', ['1.26', '1.27'])
  const out = fs
    .readFileSync(process.env.GITHUB_OUTPUT, 'utf8')
    .replace(/ghadelimiter_[0-9a-f-]+/g, 'DELIM')
  expect(out).toEqual(
    'latest<<DELIM\n1.27\nDELIM\nmatrix<<DELIM\n["1.26","1.27"]\nDELIM\n'
  )
})

test('writeSummaryTable appends an HTML table', () => {
  writeSummaryTable([
    [
      {data: 'Output', header: true},
      {data: 'Value', header: true}
    ],
    ['latest', '1.27']
  ])
  expect(fs.readFileSync(process.env.GITHUB_STEP_SUMMARY, 'utf8')).toEqual(
    '<table><tr><th>Output</th><th>Value</th></tr><tr><td>latest</td><td>1.27</td></tr></table>\n'
  )
})

test('setFailed sets a failing exit code', () => {
  const write = jest
    .spyOn(process.stdout, 'write')
    .mockImplementation(() => true)
  setFailed('boom\nline 2')
  expect(process.exitCode).toBe(1)
  expect(write).toHaveBeenCalledWith('::error::boom%0Aline 2\n')
  write.mockRestore()
})
