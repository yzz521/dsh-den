/**
 * 把 Electron 下载到 ~/.dsh/electron，Windows / macOS / Linux 共用。
 * 已经有可执行文件就直接退出。依赖装在本插件里，不要求同事再装 dsh-pet。
 */
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { downloadArtifact } from '@electron/get'
import extract from '@electron-internal/extract-zip'

const HOME = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '', '.dsh')
const VERSION = process.env.DSH_PET_ELECTRON_VERSION || '43.3.0'
const MIRROR = process.env.DSH_PET_ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/'
const TARGET_DIR = resolve(HOME, 'electron')
const ELECTRON_REL = process.platform === 'win32'
  ? 'electron.exe'
  : process.platform === 'darwin'
    ? join('Electron.app', 'Contents', 'MacOS', 'Electron')
    : 'electron'
const EXE = join(TARGET_DIR, ELECTRON_REL)

async function main() {
  if (existsSync(EXE)) {
    console.log(EXE)
    return
  }
  mkdirSync(TARGET_DIR, { recursive: true })
  const zipPath = await downloadArtifact({
    version: `v${VERSION}`,
    artifactName: 'electron',
    mirrorOptions: { mirror: MIRROR.replace(/\/$/, '') + '/' },
    downloadOptions: { quiet: true },
  })
  await extract(zipPath, { dir: TARGET_DIR })
  if (!existsSync(EXE)) throw new Error(`解压后没有找到 ${ELECTRON_REL}`)
  console.log(EXE)
}

main().catch((error) => {
  console.error(`[ensure-electron] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
