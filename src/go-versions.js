import fs from 'node:fs'

/**
 * A release as listed by https://go.dev/dl/?mode=json.
 *
 * @typedef {{version: string, stable: boolean}} GoRelease
 */

/**
 * A version reduced to major, minor and patch numbers.
 *
 * @typedef {[number, number, number]} Triple
 */

/**
 * Find the first `major[.minor[.patch]]` in a string, like semver's
 * coerce(). Missing parts are 0, and any pre-release suffix is ignored,
 * so `1.18beta2` gives [1, 18, 0].
 *
 * @param {string} version
 * @returns {Triple | null}
 */
const coerce = version => {
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(version)
  if (m === null) {
    return null
  }
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)]
}

/**
 * @param {Triple} a
 * @param {Triple} b
 * @returns {number} negative if a < b, 0 if equal, positive if a > b
 */
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/**
 * Compare two version strings on their coerced triples. Returns null if
 * one of them has no version number.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number | null}
 */
const compareVersions = (a, b) => {
  const ca = coerce(a)
  const cb = coerce(b)
  if (ca === null || cb === null) {
    return null
  }
  return compare(ca, cb)
}

/**
 * Rewrite a Go version in strict semver syntax: `1.16` -> `1.16.0` and
 * `1.18beta2` -> `1.18.0-beta.2`.
 *
 * @param {string} version
 * @returns {string}
 */
const strictSemver = version => {
  const m = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?([^0-9.]+)?(\d+)?/.exec(version)
  if (m === null) {
    throw new Error(`Not a Go version: ${version}`)
  }
  const [, major, minor = '0', patch = '0', pre, preNum] = m
  const prerelease = pre
    ? `-${pre}${preNum !== undefined ? `.${preNum}` : ''}`
    : ''
  return `${major}.${minor}.${patch}${prerelease}`
}

/**
 * @param {string} path
 * @returns {string}
 */
const gomod = path => {
  return fs.readFileSync(path, 'utf8')
}

/**
 * @param {string} content
 * @returns {string}
 */
const getGoModVersion = content => {
  const r = /\ngo ([^\n]*)\n/s
  const matches = r.exec(content)
  if (matches === null) {
    throw new Error('No go version in go.mod')
  }
  return matches[1]
}

/**
 * @param {string} content
 * @returns {string}
 */
const modulename = content => {
  const r = /module ([^\n]*)\n/s
  const matches = r.exec(content)
  if (matches === null) {
    throw new Error('No module path in go.mod')
  }
  return matches[1]
}

/**
 * @param {boolean} withUnsupported
 * @returns {Promise<GoRelease[]>}
 */
const getVersions = async withUnsupported => {
  let url = 'https://go.dev/dl/?mode=json'
  if (withUnsupported) {
    url += '&include=all'
  }
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `Could not fetch Go versions from https://go.dev/dl/: ${response.status}`
    )
  }
  return /** @type {GoRelease[]} */ (await response.json())
}

/**
 * @param {string} min
 * @param {boolean} withUnstable
 * @param {boolean} withPatchLevel
 * @param {boolean} withLatestPatches
 * @param {boolean} withStrictSemver
 * @param {GoRelease[]} tags
 * @returns {string[]}
 */
const matrix = (
  min,
  withUnstable,
  withPatchLevel,
  withLatestPatches,
  withStrictSemver,
  tags
) => {
  const minClean = coerce(min)
  if (minClean === null) {
    throw new Error(`Minimal version isn't quite right: ${min}`)
  }
  if (withUnstable && withLatestPatches) {
    throw new Error(
      'The options "unstable" and "latest-patches-only" cannot be used together'
    )
  }
  if (!withUnstable) {
    tags = tags.filter(tag => tag.stable === true)
  }
  const r = /^go(.*)$/
  let versions = tags.map(tag => {
    const matches = r.exec(tag.version)
    return matches ? matches[1] : tag.version
  })
  versions = versions.filter(v => {
    const v2 = coerce(v)
    return v2 !== null && compare(v2, minClean) >= 0
  })
  if (withStrictSemver) {
    versions = versions.map(strictSemver)
  }
  if (!withPatchLevel) {
    versions = versions.map(version => {
      const parts = version.split('.')
      return `${parts[0]}.${parts[1]}`
    })
  } else if (withLatestPatches) {
    // Group by major.minor and keep only the latest patch version
    /** @type {Record<string, string[]>} */
    const grouped = {}
    versions.forEach(version => {
      const parts = version.split('.')
      const majorMinor = `${parts[0]}.${parts[1]}`
      if (!grouped[majorMinor]) {
        grouped[majorMinor] = []
      }
      grouped[majorMinor].push(version)
    })
    versions = Object.values(grouped).map(group => latest(group))
  }
  versions = [...new Set(versions)]
  return versions.reverse()
}

/**
 * @param {string[]} versions
 * @returns {string}
 */
const latest = versions => {
  return versions.reduce((acc, val) => {
    const c = compareVersions(val, acc)
    return c !== null && c >= 0 ? val : acc
  })
}

/**
 * @param {string[]} versions
 * @returns {string}
 */
const minimal = versions => {
  return versions.reduce((acc, val) => {
    const c = compareVersions(val, acc)
    return c !== null && c <= 0 ? val : acc
  })
}

export {
  coerce,
  getGoModVersion,
  getVersions,
  gomod,
  latest,
  matrix,
  minimal,
  modulename,
  strictSemver
}
