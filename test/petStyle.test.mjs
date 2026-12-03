import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clearPetStyle, readPetStyle, sanitizePetSvg, writePetStyle } from '../lib/desktop/petStyle.js'

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'

test('去掉 SVG 里的 style，避免把整个桌宠藏起来', () => {
  const raw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>body{display:none}</style><circle id="pet" cx="5" cy="5" r="4"/></svg>'
  const clean = sanitizePetSvg(raw)
  assert.equal(clean.includes('<style'), false)
  assert.match(clean, /id="petu-pet"/)
  assert.match(clean, /<circle/)
})

test('只收下完整的 svg，拒绝脚本和普通网页', () => {
  assert.equal(sanitizePetSvg(`<?xml version="1.0"?>\n${svg}`), svg)
  assert.equal(sanitizePetSvg('<html><svg></svg></html>'), undefined)
  assert.equal(sanitizePetSvg('<svg><script>alert(1)</script></svg>'), undefined)
  assert.equal(sanitizePetSvg('<svg onload="alert(1)"></svg>'), undefined)
  assert.equal(sanitizePetSvg('<svg><foreignObject></foreignObject></svg>'), undefined)
})

test('上传后读到自定义文件，恢复后回到内置 Mori', () => {
  const home = mkdtempSync(join(tmpdir(), 'pet-style-'))
  const before = readPetStyle(home)
  assert.equal(before.custom, false)
  assert.match(before.svg, /<svg[\s>]/)

  const saved = writePetStyle(svg, home)
  assert.equal(saved.custom, true)
  assert.equal(saved.svg, svg)
  assert.ok(saved.revision > 0)

  const again = readPetStyle(home)
  assert.equal(again.custom, true)
  assert.equal(again.svg, svg)

  const restored = clearPetStyle(home)
  assert.equal(restored.custom, false)
  assert.match(restored.svg, /Mori|petTitle|eyes-idle/)
})

test('坏文件不当成自定义样式', () => {
  assert.throws(() => writePetStyle('<p>nope</p>', mkdtempSync(join(tmpdir(), 'pet-style-bad-'))), /SVG/)
})
