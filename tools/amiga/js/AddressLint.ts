// AddressLint: keeps a remake's source free of the original's addresses. While a remake is written from a
// disassembly its comments name routines (F_1D72, L_2D04) and memory addresses ($18F6A); once a rule is
// understood the code should say what it does, and the trail back to the listing belongs in notes (see
// SourceTrail.mjs). Lists every line in the folder's source files that names one, and fails if any do.
// From local/wreckers/tools/noaddresses.mjs.
//
//   npx tsx js/AddressLint.ts <source folder> [regex]
//   (default regex: F_ or L_ followed by 4-5 hex digits, or $ followed by 3-5 hex digits)
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

/** A line naming an address. */
export interface AddressFinding {
  file: string
  line: number
  text: string
}

export class AddressLint {
  static readonly PATTERN = /F_[0-9A-F]{4,5}|L_[0-9A-F]{4,5}|\$[0-9A-F]{3,5}\b/

  declare folder: string
  declare pattern: RegExp

  /**
   * @param folder the source folder (its .js, .mjs and .ts files, not recursive)
   * @param pattern what counts as an address
   */
  constructor (folder: string, pattern: RegExp = AddressLint.PATTERN) {
    this.folder = folder
    this.pattern = pattern
  }

  /** @returns every line naming an address */
  findings (): AddressFinding[] {
    const out: AddressFinding[] = []
    for (const f of fs.readdirSync(this.folder).filter((n) => /\.(m?js|ts)$/.test(n)).sort()) {
      const file = path.join(this.folder, f)
      fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => {
        if (this.pattern.test(text)) out.push({ file, line: i + 1, text: text.trim() })
      })
    }
    return out
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [folder, regex] = process.argv.slice(2)
  if (!folder) {
    console.log('usage: npx tsx js/AddressLint.ts <source folder> [regex]')
    process.exit(2)
  }
  const found = new AddressLint(folder, regex ? new RegExp(regex) : undefined).findings()
  for (const f of found) console.log(`${f.file}:${f.line}: ${f.text}`)
  console.log(found.length ? `${found.length} lines name addresses` : 'no addresses')
  process.exit(found.length ? 1 : 0)
}
