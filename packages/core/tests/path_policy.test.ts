import { describe, expect, it } from 'vitest'

import { resolve } from 'node:path'

import {
  parseRelativePath,
  isPathWithinRoot,
  resolveWorkspacePath
} from '../src/security/path_policy'

describe('Path Policy', () => {
  it('accepts a normal relative path', () => {
    expect(parseRelativePath('papers/report.pdf')).toEqual(['papers', 'report.pdf'])
  })

  it('accepts Windows path separators', () => {
    expect(parseRelativePath('papers\\report.pdf')).toEqual(['papers', 'report.pdf'])
  })

  it('accepts international filenames', () => {
    expect(parseRelativePath('科研资料/实验结果.csv')).toEqual(['科研资料', '实验结果.csv'])
  })

  it('accepts root only when explicitly allowed', () => {
    expect(parseRelativePath('.', true)).toEqual([])

    expect(() => {
      parseRelativePath('.')
    }).toThrow()
  })

  it.each([
    '',
    '..',
    '../secret.txt',
    '..\\secret.txt',
    'data/../../secret.txt',
    'data/./report.txt',
    '/etc/passwd',
    '\\Windows',
    'C:\\Windows\\file.txt',
    'C:Windows',
    '\\\\server\\share\\file.txt',
    '\\\\?\\C:\\Windows',
    '\\\\.\\PhysicalDrive0',
    'report.txt:stream',
    'report.txt::$DATA',
    'CON',
    'NUL.txt',
    'AUX.txt',
    'COM1.txt',
    'LPT9.log',
    'COM¹.txt',
    'report.txt.',
    'report.txt ',
    'data//report.txt',
    'data\\',
    'file?.txt',
    'file*.txt',
    'file\0.txt'
  ])('rejects unsafe path: %s', (path) => {
    expect(() => {
      parseRelativePath(path)
    }).toThrow()
  })

  it('rejects an excessively long segment', () => {
    expect(() => {
      parseRelativePath('a'.repeat(256))
    }).toThrow()
  })

  it('rejects excessive directory depth', () => {
    expect(() => {
      parseRelativePath(Array(129).fill('folder').join('/'))
    }).toThrow()
  })

  it('accepts a path inside the root', () => {
    const root = resolve('Research')

    const target = resolve(root, 'data', 'report.txt')

    expect(isPathWithinRoot(root, target)).toBe(true)
  })

  it('rejects sibling directories with the same prefix', () => {
    const root = resolve('Research')

    const target = resolve('ResearchBackup', 'secret.txt')

    expect(isPathWithinRoot(root, target)).toBe(false)
  })

  it('rejects a parent directory', () => {
    const root = resolve('Research')

    const target = resolve(root, '..')

    expect(isPathWithinRoot(root, target)).toBe(false)
  })

  it('resolves a validated relative path', () => {
    const root = resolve('Research')

    expect(resolveWorkspacePath(root, 'data/report.txt')).toBe(resolve(root, 'data', 'report.txt'))
  })
})
