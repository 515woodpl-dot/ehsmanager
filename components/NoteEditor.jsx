import { useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'

// Notepad for a checklist step: Return makes a new line; B / I / list buttons
// (or Cmd/Ctrl+B, Cmd/Ctrl+I) add light formatting. Saved as plain text with
// **bold**, *italic*, "- " bullets and "[ ] " to-dos (see lib/noteFormat.js).
export const NOTE_MAX = 5000

export function NoteEditor({ initial = '', onSave, onClose }) {
  const [text, setText] = useState(initial)
  const ref = useRef(null)
  const latest = useRef(initial)
  latest.current = text

  const grow = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + 2, 420)}px` } }
  useEffect(() => { const el = ref.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); grow() } }, [])
  useEffect(grow, [text])

  const replace = (value, start, end) => {
    setText(value.slice(0, NOTE_MAX))
    requestAnimationFrame(() => { const el = ref.current; if (el) { el.focus(); el.setSelectionRange(start, end) } })
  }
  // Wraps the selection in a marker (or removes it if it is already there).
  const wrap = mark => {
    const el = ref.current; if (!el) return
    const { selectionStart: s, selectionEnd: e, value } = el
    const before = value.slice(0, s), sel = value.slice(s, e), after = value.slice(e)
    if (before.endsWith(mark) && after.startsWith(mark)) return replace(before.slice(0, -mark.length) + sel + after.slice(mark.length), s - mark.length, e - mark.length)
    const word = sel || (mark === '**' ? 'bold' : 'italic')
    replace(before + mark + word + mark + after, s + mark.length, s + mark.length + word.length)
  }
  // Toggles a prefix ("- " or "[ ] ") on every selected line.
  const prefixLines = prefix => {
    const el = ref.current; if (!el) return
    const { selectionStart: s, selectionEnd: e, value } = el
    const lineStart = value.lastIndexOf('\n', s - 1) + 1
    const lineEnd = value.indexOf('\n', e) === -1 ? value.length : value.indexOf('\n', e)
    const lines = value.slice(lineStart, lineEnd).split('\n')
    const all = lines.every(l => l.startsWith(prefix))
    const next = lines.map(l => all ? l.slice(prefix.length) : (l.startsWith(prefix) ? l : prefix + l)).join('\n')
    const caret = lineStart + next.length // cursor after the (last) line, ready to type
    replace(value.slice(0, lineStart) + next + value.slice(lineEnd), caret, caret)
  }
  const onKeyDown = e => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**'); return }
    if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('*'); return }
    if (mod && e.key === 'Enter') { e.preventDefault(); done(); return }
    if (e.key === 'Escape') { e.preventDefault(); done(); return }
    // Return inside a list continues it; Return on an empty list line ends it.
    if (e.key === 'Enter' && !e.shiftKey) {
      const el = e.currentTarget, { selectionStart: s, value } = el
      if (s !== el.selectionEnd) return
      const lineStart = value.lastIndexOf('\n', s - 1) + 1
      const line = value.slice(lineStart, s)
      const m = line.match(/^(\s*(?:[-•]\s|\[(?: |x|X)\]\s))/)
      if (!m) return
      e.preventDefault()
      if (line.trim() === m[1].trim()) return replace(value.slice(0, lineStart) + value.slice(s), lineStart, lineStart)
      const cont = m[1].replace(/\[(x|X)\]/, '[ ]')
      replace(value.slice(0, s) + '\n' + cont + value.slice(s), s + 1 + cont.length, s + 1 + cont.length)
    }
  }
  const done = () => { onSave(latest.current.replace(/\s+$/, '')); onClose() }

  // Buttons keep the text box focused (no blur) so the selection survives.
  const tool = (label, title, action, style = {}) => (
    <button type="button" title={title} aria-label={title} onMouseDown={e => e.preventDefault()} onClick={action}
      style={{ ...T.btnSm, minWidth: 34, justifyContent: 'center', ...style }}>{label}</button>
  )
  return (
    <div style={{ marginTop: 6, border: `1px solid ${C.border2}`, borderRadius: 10, background: '#fff', overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 4, padding: 6, borderBottom: `1px solid ${C.border}`, background: C.surface2, flexWrap: 'wrap' }}>
        {tool('B', 'Bold (Ctrl/Cmd+B)', () => wrap('**'), { fontWeight: 700 })}
        {tool('I', 'Italic (Ctrl/Cmd+I)', () => wrap('*'), { fontStyle: 'italic', fontFamily: 'Georgia, serif' })}
        {tool('• List', 'Bulleted list', () => prefixLines('- '))}
        {tool('☐ To-do', 'To-do list', () => prefixLines('[ ] '))}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 11, color: C.faint, alignSelf: 'center', paddingRight: 4 }}>{text.length > NOTE_MAX - 300 ? `${NOTE_MAX - text.length} left` : ''}</span>
      </div>
      <textarea ref={ref} value={text} onChange={e => setText(e.target.value.slice(0, NOTE_MAX))} onKeyDown={onKeyDown}
        onBlur={() => onSave(latest.current.replace(/\s+$/, ''))}
        placeholder={'Notes: registrar, login location, dates…\nReturn for a new line.'} rows={4}
        style={{ display: 'block', width: '100%', boxSizing: 'border-box', border: 'none', outline: 'none', resize: 'none', padding: '10px 12px', fontSize: 16, lineHeight: 1.5, fontFamily: 'inherit', color: C.text, background: '#fff', minHeight: 96 }} />
      <div style={{ display: 'flex', gap: 8, padding: '6px 8px 8px', justifyContent: 'flex-end' }}>
        <button type="button" style={T.btnPrimary} onMouseDown={e => e.preventDefault()} onClick={done}>Done</button>
      </div>
    </div>
  )
}
