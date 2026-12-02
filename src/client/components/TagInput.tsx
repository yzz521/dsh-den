/**
 * 任务标签输入（新建/编辑/详情共用一个实现）。
 *
 * 交互目标 = 用户要的「像微信通讯录标签」：写过的标签下次能直接点选复用，
 * 也能当场输入新标签。标签数组由调用方持有（受控组件），本组件不发请求。
 *
 * 为什么校验走 shared/tags 而不是自己 trim：
 * 输入、HTTP、AI 工具必须同一套规则，否则同一个标签在不同入口会被存成不同写法。
 */
import { useMemo, useRef, useState } from 'react'
import { normalizeTags } from '../../shared/tags.js'
import { useI18n } from '../i18n.js'

export interface TagInputProps {
  value: string[]
  /** 历史标签（已按出现次数排序）；组件内部会过滤掉已选中的。 */
  suggestions: readonly string[]
  onChange: (next: string[]) => void
  placeholder?: string
  disabled?: boolean
}

export function TagInput({ value, suggestions, onChange, placeholder, disabled = false }: TagInputProps): JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const options = useMemo(() => {
    const query = text.trim().replace(/^#/, '')
    return suggestions
      .filter((tag) => !value.includes(tag) && (query === '' || tag.includes(query)))
      .slice(0, 8)
  }, [suggestions, text, value])

  function commit(raw: string): void {
    const candidate = raw.trim()
    if (candidate === '') return
    const checked = normalizeTags([...value, candidate])
    if (!checked.ok) {
      setError(checked.error)
      return
    }
    onChange(checked.tags)
    setText('')
    setError('')
    setOpen(false)
    inputRef.current?.focus()
  }

  function remove(tag: string): void {
    onChange(value.filter((item) => item !== tag))
    setError('')
  }

  return (
    <div className={`wb-tag-input${disabled ? ' disabled' : ''}`}>
      <div className="wb-tag-input-box" onClick={() => inputRef.current?.focus()}>
        {value.map((tag) => (
          <span className="wb-tag-chip" key={tag}>
            {tag}
            <button
              type="button"
              className="wb-tag-chip-x"
              aria-label={t('删除标签 {tag}', { tag })}
              disabled={disabled}
              onClick={(event) => { event.stopPropagation(); remove(tag) }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={text}
          disabled={disabled}
          placeholder={value.length === 0 ? (placeholder ?? t('输入标签，回车添加')) : t('继续添加')}
          aria-label={t('任务标签')}
          onChange={(event) => { setText(event.target.value); setOpen(true); setError('') }}
          onFocus={() => setOpen(true)}
          onBlur={() => { window.setTimeout(() => setOpen(false), 120) }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
              event.preventDefault()
              commit(text)
            } else if (event.key === 'Escape') {
              setOpen(false)
            } else if (event.key === 'Backspace' && text === '' && value.length > 0) {
              onChange(value.slice(0, -1))
            }
          }}
        />
      </div>
      {open && options.length > 0 && (
        <div className="wb-tag-menu" role="listbox" aria-label={t('历史标签')}>
          <div className="wb-tag-menu-title">{t('历史标签 · 点击复用')}</div>
          {options.map((tag) => (
            <button
              type="button"
              key={tag}
              className="wb-tag-option"
              role="option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { commit(tag); inputRef.current?.focus() }}
            >
              <span>{tag}</span>
              <span className="wb-tag-option-hint">{t('复用')}</span>
            </button>
          ))}
        </div>
      )}
      {error !== '' && <div className="wb-tag-error" role="alert">{error}</div>}
    </div>
  )
}
