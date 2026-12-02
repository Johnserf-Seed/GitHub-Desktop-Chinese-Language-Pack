const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { compareVersions } = require('../generate.cjs')

const [previous, version] = process.argv.slice(2)
if (![previous, version].every(v => /^\d+\.\d+\.\d+$/.test(v)) || compareVersions(version, previous) <= 0) {
  throw new Error('Expected an upgrade between two stable versions')
}
function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
}
const oldPack = 'app-' + previous
const newPack = 'app-' + version
const branch = 'version/' + previous
const url = 'https://github.com/' + process.env.GITHUB_REPOSITORY
const base = git('rev-parse', 'HEAD')
if (git('status', '--porcelain', '--untracked-files=no') ||
    git('ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0] !== base) {
  throw new Error('main moved or the checkout is dirty; rerun from current main')
}
if (git('ls-remote', 'origin', 'refs/heads/' + branch, 'refs/tags/v' + version)) {
  throw new Error('Archive branch or new tag already exists; check before publishing')
}
if (JSON.parse(fs.readFileSync(path.join('dist', newPack, 'manifest.json'))).version !== version ||
    JSON.parse(fs.readFileSync(path.join(oldPack, 'manifest.json'))).version !== previous) {
  throw new Error('Package version mismatch')
}

const readme = fs.readFileSync('README.md', 'utf8').replace(/\r\n/g, '\n')
const history = '\n## 历史版本\n'
const table = '| GitHub Desktop 版本 | 安装说明 | 下载 |\n| --- | --- | --- |\n'
if (readme.split(history).length !== 2 || readme.split(table).length !== 2 ||
    !readme.includes('releases/download/v' + previous + '/') || !readme.includes('archive/refs/heads/main.zip')) {
  throw new Error('README version links or archive table changed')
}
const [intro, rest] = readme.split(history)
const row = '| ' + previous + ' | [查看 ' + previous + ' 分支](' + url + '/tree/' + branch +
  ') | [下载 ZIP](' + url + '/archive/refs/heads/' + branch + '.zip) |\n'
const nextReadme = intro.replaceAll(previous, version) + history + rest.replace(table, table + row)
const archiveReadme = readme.replaceAll('archive/refs/heads/main.zip', 'archive/refs/heads/' + branch + '.zip')
  .replace('当前主分支提供', '此历史分支提供')
  .replace(history, '\n[返回主分支查看最新版](' + url + ')\n' + history)
git('switch', '--detach', base)
fs.writeFileSync('README.md', archiveReadme)
git('add', '--', 'README.md')
git('commit', '-m', 'docs: archive GitHub Desktop ' + previous)
const archiveCommit = git('rev-parse', 'HEAD')
git('switch', '--detach', base)

// Only the versioned directory directly under this checkout may be removed.
if (path.dirname(fs.realpathSync(oldPack)) !== fs.realpathSync('.')) throw new Error('Invalid archive directory')
git('rm', '-rq', '--', oldPack)
fs.cpSync(path.join('dist', newPack), newPack, { recursive: true, errorOnExist: true, force: false })
fs.writeFileSync('README.md', nextReadme)
git('add', '--', newPack, 'README.md')
git('commit', '-m', 'feat: publish GitHub Desktop ' + version + ' Chinese language pack')
git('push', '--atomic', 'origin', archiveCommit + ':refs/heads/' + branch, 'HEAD:refs/heads/main', 'HEAD:refs/tags/v' + version)
