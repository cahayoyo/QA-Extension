// WXT names archives "<name>-<version>-<browser>.zip"; releases want "mea-toolkit-v<version>.zip".
import { readdirSync, renameSync } from 'node:fs'

const dir = '.output/'
const source = readdirSync(dir).find((name) => /^mea-toolkit-[\d.]+-chrome\.zip$/.test(name))
if (!source) throw new Error('mea-toolkit zip not found in .output')

const target = source.replace(/-chrome\.zip$/, '.zip').replace(/^mea-toolkit-/, 'mea-toolkit-v')
renameSync(dir + source, dir + target)
console.log(`release zip: ${dir}${target}`)
