/**
 * 桌宠外形：默认用包内的 Mori，用户上传的 SVG 落在
 * `~/.dsh/workbench/pet-style.svg`，有这份文件就用它。
 */
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PET_SVG_MAX_BYTES = 512 * 1024

export interface PetStyle {
  custom: boolean
  revision: number
  svg: string
}

export function petStyleFile(home: string = homedir()): string {
  return join(home, '.dsh', 'workbench', 'pet-style.svg')
}

export function builtinPetSvg(moduleUrl: string = import.meta.url): string {
  return readFileSync(join(dirname(fileURLToPath(moduleUrl)), '../../desktop/mori/assets/pet-character.svg'), 'utf8')
}

/** 收下用户上传的 SVG。不合规则返回 undefined，调用方负责告诉用户原因。 */
export function sanitizePetSvg(raw: string): string | undefined {
  const text = raw.replace(/^\uFEFF/, '').trim()
  if (text.length === 0 || Buffer.byteLength(text) > PET_SVG_MAX_BYTES) return undefined
  if (/<!DOCTYPE|<!ENTITY|<script[\s>]|<\/script|<foreignObject|<iframe[\s>]|javascript:/i.test(text)) return undefined
  if (/\son[a-z]+\s*=/i.test(text)) return undefined
  const start = text.search(/<svg[\s>]/i)
  if (start < 0) return undefined
  let svg = text.slice(start).replace(/<style[\s\S]*?<\/style>/gi, '')
  if (!/<\/svg>\s*$/i.test(svg)) return undefined
  if (!/<(path|circle|rect|ellipse|polygon|polyline|image|text|use|line)\b/i.test(svg)) return undefined
  if (!/id=["']eyes-idle["']/.test(svg)) svg = isolateSvgIds(svg)
  return svg
}

/** 避免用户 SVG 的 id 抢走页面上的 #pet、#panel 这些节点。 */
function isolateSvgIds(svg: string): string {
  const ids = new Set<string>()
  for (const match of svg.matchAll(/\sid="([^"]+)"/gi)) {
    if (match[1]) ids.add(match[1])
  }
  let out = svg
  for (const id of ids) {
    const next = `petu-${id.replace(/[^A-Za-z0-9_-]/g, '')}`
    out = out.split(`id="${id}"`).join(`id="${next}"`)
    out = out.split(`url(#${id})`).join(`url(#${next})`)
    out = out.split(`href="#${id}"`).join(`href="#${next}"`)
  }
  return out
}

export function readPetStyle(home: string = homedir()): PetStyle {
  const file = petStyleFile(home)
  try {
    const info = statSync(file)
    const svg = sanitizePetSvg(readFileSync(file, 'utf8'))
    if (svg === undefined) throw new Error('custom svg rejected')
    return { custom: true, revision: Math.round(info.mtimeMs), svg }
  } catch {
    return { custom: false, revision: 0, svg: builtinPetSvg() }
  }
}

export function writePetStyle(raw: string, home: string = homedir()): PetStyle {
  const svg = sanitizePetSvg(raw)
  if (svg === undefined) throw new Error('请上传一份小于 512KB、不含脚本的 SVG 文件')
  const file = petStyleFile(home)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, svg)
  return readPetStyle(home)
}

export function clearPetStyle(home: string = homedir()): PetStyle {
  rmSync(petStyleFile(home), { force: true })
  return readPetStyle(home)
}
