import { proof } from './proof.mjs'

const key = process.argv[2]
if (!key) throw new Error('请给出改动的文案名')
console.log(JSON.stringify(proof().filter(row => row.key === key)))
