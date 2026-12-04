// WXT names archives "<name>-<version>-<browser>.zip"; releases want "mea-toolkit-v<version>.zip".
import { readdirSync, readFileSync, renameSync } from 'node:fs'

const dir = '.output/'
const source = readdirSync(dir).find((name) => /^mea-toolkit-[\d.]+-chrome\.zip$/.test(name))
if (!source) throw new Error('mea-toolkit zip not found in .output')

// Zip entry names are stored uncompressed, so a raw scan catches stray dev tooling.
const zip = readFileSync(dir + source)
for (const stray of ['.opencode/', '.impeccable/']) {
  if (zip.includes(stray)) throw new Error(`${stray} leaked into ${source}`)
}

const target = source.replace(/-chrome\.zip$/, '.zip').replace(/^mea-toolkit-/, 'mea-toolkit-v')
renameSync(dir + source, dir + target)
console.log(`release zip: ${dir}${target}`)
