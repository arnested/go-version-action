// A small replacement for the parts of @actions/core that this action
// uses. The action runs from source with no node_modules, so it must
// not have runtime dependencies.

import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import {EOL} from 'node:os'

/**
 * @typedef {{data: string, header?: boolean}} TableCell
 * @typedef {(string | TableCell)[]} TableRow
 */

/**
 * Get the value of an action input.
 *
 * @param {string} name
 * @returns {string}
 */
const getInput = name => {
  const value =
    process.env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] || ''
  return value.trim()
}

const trueValues = ['true', 'True', 'TRUE']
const falseValues = ['false', 'False', 'FALSE']

/**
 * Get the value of a boolean action input (YAML 1.2 core schema).
 *
 * @param {string} name
 * @returns {boolean}
 */
const getBooleanInput = name => {
  const value = getInput(name)
  if (trueValues.includes(value)) {
    return true
  }
  if (falseValues.includes(value)) {
    return false
  }
  throw new TypeError(
    `Input does not meet YAML 1.2 "Core Schema" specification: ${name}\n` +
      `Support boolean input list: \`true | True | TRUE | false | False | FALSE\``
  )
}

/**
 * @param {unknown} value
 * @returns {string}
 */
const toCommandValue = value => {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'string') {
    return value
  }
  return JSON.stringify(value)
}

/**
 * @param {string} value
 * @returns {string}
 */
const escapeData = value =>
  value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')

/**
 * Set an action output.
 *
 * @param {string} name
 * @param {unknown} value
 */
const setOutput = (name, value) => {
  const filePath = process.env.GITHUB_OUTPUT
  if (!filePath) {
    throw new Error('Unable to find environment variable for $GITHUB_OUTPUT.')
  }
  const delimiter = `ghadelimiter_${randomUUID()}`
  const converted = toCommandValue(value)
  if (name.includes(delimiter) || converted.includes(delimiter)) {
    throw new Error(
      `Unexpected input: name or value contains the delimiter ${delimiter}`
    )
  }
  fs.appendFileSync(
    filePath,
    `${name}<<${delimiter}${EOL}${converted}${EOL}${delimiter}${EOL}`,
    {encoding: 'utf8'}
  )
}

/**
 * Write a line to the log.
 *
 * @param {string} message
 */
const info = message => {
  process.stdout.write(message + EOL)
}

/**
 * Write a warning annotation.
 *
 * @param {string} message
 */
const warning = message => {
  process.stdout.write(`::warning::${escapeData(message)}${EOL}`)
}

/**
 * Write an error annotation and mark the step as failed.
 *
 * @param {string} message
 */
const setFailed = message => {
  process.exitCode = 1
  process.stdout.write(`::error::${escapeData(message)}${EOL}`)
}

/**
 * @param {string} tag
 * @param {string} content
 * @returns {string}
 */
const wrap = (tag, content) => `<${tag}>${content}</${tag}>`

/**
 * Append an HTML table to the job summary.
 *
 * @param {TableRow[]} rows
 */
const writeSummaryTable = rows => {
  const filePath = process.env.GITHUB_STEP_SUMMARY
  if (!filePath) {
    throw new Error(
      'Unable to find environment variable for $GITHUB_STEP_SUMMARY. Check if your runtime environment supports job summaries.'
    )
  }
  const body = rows
    .map(row =>
      wrap(
        'tr',
        row
          .map(cell =>
            typeof cell === 'string'
              ? wrap('td', cell)
              : wrap(cell.header ? 'th' : 'td', cell.data)
          )
          .join('')
      )
    )
    .join('')
  fs.appendFileSync(filePath, wrap('table', body) + EOL, {encoding: 'utf8'})
}

export {
  getBooleanInput,
  getInput,
  info,
  setFailed,
  setOutput,
  warning,
  writeSummaryTable
}
