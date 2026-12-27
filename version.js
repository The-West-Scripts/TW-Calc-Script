const { spawnSync } = require('child_process');
const { version } = require('./package.json');

const { ENV = 'dev' } = process.env;

// no sha when git or the repository is missing (e.g. a source zip)
const sha = ENV === 'dev' && spawnSync('git', ['rev-parse', '--short=5', 'HEAD'], { encoding: 'utf8' }).stdout;

// "+" and not "-", semver reads "2.11.7-abcde" as older than 2.11.7, so a userscript manager could replace the dev build
module.exports = sha ? `${version}+${sha.trim()}` : version;
