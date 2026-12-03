import { describe, expect, it } from 'vitest'

import { classifyFile, getFileExtension, isHiddenName } from '@fileflow/core'

describe('File Classifier', () => {
  it.each([
    ['report.pdf', 'document'],
    ['document.docx', 'document'],
    ['photo.png', 'image'],
    ['music.mp3', 'audio'],
    ['video.mp4', 'video'],
    ['archive.zip', 'archive'],
    ['dataset.tar.gz', 'archive'],
    ['results.xlsx', 'spreadsheet'],
    ['results.csv', 'spreadsheet'],
    ['slides.pptx', 'presentation'],
    ['main.ts', 'code'],
    ['simulation.py', 'code'],
    ['config.json', 'data'],
    ['capture.pcapng', 'data'],
    ['setup.exe', 'executable'],
    ['script.ps1', 'executable'],
    ['unknown.xyz', 'other'],
    ['README', 'other'],
    ['研究论文.PDF', 'document']
  ])('classifies %s as %s', (name, category) => {
    expect(classifyFile(name)).toBe(category)
  })

  it('normalizes uppercase extensions', () => {
    expect(getFileExtension('report.PDF')).toBe('pdf')
  })

  it('returns an empty extension for extensionless files', () => {
    expect(getFileExtension('README')).toBe('')
  })

  it('handles dotfiles without extensions', () => {
    expect(getFileExtension('.gitignore')).toBe('')
  })

  it('detects hidden file names', () => {
    expect(isHiddenName('.gitignore')).toBe(true)
  })

  it('detects hidden directory names', () => {
    expect(isHiddenName('.config')).toBe(true)
  })

  it('does not classify normal names as hidden', () => {
    expect(isHiddenName('report.pdf')).toBe(false)
  })
})
