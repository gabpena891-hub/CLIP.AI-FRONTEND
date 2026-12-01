import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Clean Architecture dependency rule', () => {
  it('keeps React and transport details out of the inner layers', () => {
    for (const layer of ['domain', 'application']) {
      const directory = resolve('src', layer)
      for (const file of readdirSync(directory).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
        const source = readFileSync(resolve(directory, file), 'utf8')
        const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(match => match[1])
        expect(imports.filter(path => /react|infrastructure|presentation/.test(path)), file).toEqual([])
      }
    }
  })
})
