/**
 * 设置里的桌宠外形。上传立即写入本机，不走「保存设置」那一排。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../api.js'
import { useI18n } from '../i18n.js'

interface PetStyleView {
  custom: boolean
  revision: number
  svg: string
}

const MAX_BYTES = 512 * 1024

export function PetStyleSettings(): ReactNode {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const [style, setStyle] = useState<PetStyleView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api<PetStyleView>('/api/workbench/pet-style')
      .then((next) => { if (!cancelled) setStyle(next) })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : t('读不到当前的桌宠样式'))
      })
    return () => { cancelled = true }
  }, [t])

  async function upload(file: File): Promise<void> {
    if (!file.name.toLowerCase().endsWith('.svg') && file.type !== 'image/svg+xml') {
      setError(t('请选择 SVG 文件'))
      return
    }
    if (file.size > MAX_BYTES) {
      setError(t('矢量文件请小于 512KB'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const next = await api<PetStyleView>('/api/workbench/pet-style', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ svg: await file.text() }),
      })
      setStyle(next)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('上传失败'))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function reset(): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      setStyle(await api<PetStyleView>('/api/workbench/pet-style', { method: 'DELETE' }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('恢复失败'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h5>{t('机器人样式')}</h5>
      <div className="wb-pet-style">
        <div className="wb-pet-preview" aria-hidden="true">
          {style ? <span dangerouslySetInnerHTML={{ __html: style.svg }} /> : null}
        </div>
        <div className="wb-pet-style-copy">
          <p className="wb-hint">
            {style?.custom
              ? t('当前是你上传的矢量。桌面上的机器人会在几秒内换上，不用点保存设置。')
              : t('当前是内置的 Mori。上传一份 SVG，桌面上的机器人就会换成它。')}
          </p>
          <div className="wb-field-row">
            <button className="wb-btn primary" type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
              {busy ? t('处理中…') : t('上传 SVG')}
            </button>
            <button className="wb-btn" type="button" disabled={busy || style?.custom !== true} onClick={() => void reset()}>
              {t('恢复内置')}
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".svg,image/svg+xml"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void upload(file)
            }}
          />
          {error ? <p className="wb-hint">{error}</p> : null}
          <p className="wb-hint">{t('只接受 SVG，小于 512KB，不能带脚本。文件记在 ~/.dsh/workbench/pet-style.svg。')}</p>
        </div>
      </div>
    </section>
  )
}
