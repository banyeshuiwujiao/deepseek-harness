import { describe, expect, it } from 'vitest'
import { fileMediaUrl } from '../src/index.ts'

describe('fileMediaUrl', () => {
  it.each(['/work/测试 文件#100%.png', 'C:\\work\\测试 文件.png'])(
    'preserves the decoded native path %s under a mounted application', (path) => {
      const url = new URL(fileMediaUrl('https://host/tools/dsh/', path)!)
      expect(url.pathname).toBe('/tools/dsh/api/file')
      expect(url.searchParams.get('path')).toBe(path)
    },
  )
  it.each(['image.png', '//host/image.png', '\\\\host\\image.png', '/work/\u0000.png', '/work/\n.png'])(
    'rejects a non-local or invalid path %s', (path) => {
      expect(fileMediaUrl('https://host/', path)).toBeUndefined()
    },
  )
  it.each([
    ['/C:/work/测试 文件.png', 'C:/work/测试 文件.png'],
    ['/e:\\work\\a.png', 'e:\\work\\a.png'],
    ['/C:/work/a.png', 'C:/work/a.png'],
  ])('normalizes a Windows drive path written with a leading slash %s', (path, nativePath) => {
    const url = new URL(fileMediaUrl('https://host/tools/dsh/', path)!)
    expect(url.pathname).toBe('/tools/dsh/api/file')
    expect(url.searchParams.get('path')).toBe(nativePath)
  })
  it.each(['/work/image.png', '/C:relative.png'])(
    'keeps a POSIX absolute path %s unchanged', (path) => {
      expect(new URL(fileMediaUrl('https://host/', path)!).searchParams.get('path')).toBe(path)
    },
  )
  it.each(['dsh-app://app/', 'dsh-app://app/index.html'])(
    'serves decoded native paths through the Desktop application %s', (base) => {
      for (const path of ['/work/测试 文件#100%.png', 'C:\\work\\测试 文件.png']) {
        const url = new URL(fileMediaUrl(base, path)!)
        expect(url.href.split('?')[0]).toBe('dsh-app://app/api/file')
        expect(url.searchParams.get('path')).toBe(path)
      }
    },
  )
  it.each(['file:///app/', 'dsh-app://shell/', 'dsh-app://app.example/', 'dsh-app://app:80/',
    'dsh-app://user@app/', 'dsh-app://app@other/', 'about:blank'])(
    'rejects an unsupported application base %s', (base) => {
      expect(fileMediaUrl(base, '/work/image.png')).toBeUndefined()
    },
  )
})
