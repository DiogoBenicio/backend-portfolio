import fs from 'fs'
import path from 'path'

const PACT_DIR = path.resolve(__dirname, '../../../../contracts/pacts')

export default function setup(): void {
  fs.mkdirSync(PACT_DIR, { recursive: true })
  for (const file of fs.readdirSync(PACT_DIR)) {
    if (file.startsWith('frontend-') && file.endsWith('.json')) {
      fs.rmSync(path.join(PACT_DIR, file))
    }
  }
}
