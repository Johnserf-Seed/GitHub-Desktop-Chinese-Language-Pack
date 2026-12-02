const fs = require('node:fs')
const path = require('node:path')
const { compareVersions } = require('../generate.cjs')

async function releaseAt(endpoint) {
  const response = await fetch('https://api.github.com/repos/' + endpoint, {
    headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' },
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('GitHub API ' + response.status + ' at ' + endpoint)
  return response.json()
}

async function main() {
  const packs = fs.readdirSync('.', { withFileTypes: true }).filter(d => d.isDirectory() && /^app-\d+\.\d+\.\d+$/.test(d.name))
  if (packs.length !== 1) throw new Error('main must contain exactly one versioned package')
  const { version: current } = JSON.parse(fs.readFileSync(path.join(packs[0].name, 'manifest.json')))
  if ('app-' + current !== packs[0].name) throw new Error('Package version mismatch')
  function output(key, value) { fs.appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n') }
  output('current', current)

  // Resume if a run pushed the refs but was interrupted before publishing the ZIP.
  const release = await releaseAt(process.env.GITHUB_REPOSITORY + '/releases/tags/v' + current)
  if (!release || release.draft) {
    output('version', current)
    output('mode', 'repair')
    console.log('Finish publishing the previously validated package ' + current)
    return
  }
  const name = 'GitHubDesktop-' + current + '-zh-CN.zip'
  if (release.prerelease || !release.assets.some(a => a.name === name && a.state === 'uploaded' && a.size > 0)) {
    throw new Error('Published release needs attention: v' + current)
  }
  const latest = await releaseAt('desktop/desktop/releases/latest')
  const match = /^release-(\d+\.\d+\.\d+)$/.exec(latest?.tag_name)
  if (!match || latest.draft || latest.prerelease) throw new Error('Unexpected upstream stable release')
  const version = match[1]
  output('version', version)
  const cmp = compareVersions(version, current)
  if (cmp < 0) throw new Error('Upstream version precedes main: ' + version)
  if (cmp === 0) {
    output('mode', 'current')
    console.log('Already published: ' + current)
    return
  }
  const asset = latest.assets.find(a => a.name === 'GitHubDesktopSetup-x64.exe')
  if (!/^sha256:[0-9a-f]{64}$/.test(asset?.digest)) throw new Error('Missing official Windows x64 SHA-256')
  output('sha256', asset.digest.slice(7))
  output('mode', 'build')
  console.log(current + ' -> ' + version)
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
