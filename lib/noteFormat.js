// Light formatting for checklist notes, stored as plain text:
//   **bold**   *italic* (or _italic_)   lines starting with "- " or "• " are bullets
//   "[ ] " / "[x] " at the start of a line are small to-dos.
// Rendered both in the app (React) and in the client handover (HTML).
import { createElement as h, Fragment } from 'react'

const INLINE = /(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|_[^_\n]+?_)/g

function inlineParts(text) {
  const parts = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) parts.push({ t: 'text', v: text.slice(last, match.index) })
    const m = match[0]
    parts.push(m.startsWith('**') ? { t: 'b', v: m.slice(2, -2) } : { t: 'i', v: m.slice(1, -1) })
    last = match.index + m.length
  }
  if (last < text.length) parts.push({ t: 'text', v: text.slice(last) })
  return parts
}

export function parseNote(note) {
  return String(note || '').split('\n').map(line => {
    const todo = line.match(/^\s*\[( |x|X)\]\s?(.*)$/)
    if (todo) return { kind: 'todo', done: todo[1] !== ' ', parts: inlineParts(todo[2]) }
    const bullet = line.match(/^\s*[-•*]\s+(.*)$/)
    if (bullet) return { kind: 'bullet', parts: inlineParts(bullet[1]) }
    return { kind: line.trim() ? 'line' : 'blank', parts: inlineParts(line) }
  })
}

const reactInline = parts => parts.map((p, i) => p.t === 'b' ? h('strong', { key: i }, p.v) : p.t === 'i' ? h('em', { key: i }, p.v) : h(Fragment, { key: i }, p.v))

// React: one block per line, keeping blank lines as space.
export function NoteView({ note, style }) {
  return h('div', { style: { lineHeight: 1.5, wordBreak: 'break-word', ...style } }, parseNote(note).map((line, i) => {
    if (line.kind === 'blank') return h('div', { key: i, style: { height: '0.7em' } })
    if (line.kind === 'bullet') return h('div', { key: i, style: { display: 'flex', gap: 6 } }, h('span', { 'aria-hidden': true }, '•'), h('span', null, reactInline(line.parts)))
    if (line.kind === 'todo') return h('div', { key: i, style: { display: 'flex', gap: 6, opacity: line.done ? 0.6 : 1 } }, h('span', { 'aria-hidden': true }, line.done ? '☑' : '☐'), h('span', { style: { textDecoration: line.done ? 'line-through' : 'none' } }, reactInline(line.parts)))
    return h('div', { key: i }, reactInline(line.parts))
  }))
}

// HTML (escaped) for the handover file.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const htmlInline = parts => parts.map(p => p.t === 'b' ? `<strong>${esc(p.v)}</strong>` : p.t === 'i' ? `<em>${esc(p.v)}</em>` : esc(p.v)).join('')
export function noteToHtml(note) {
  return parseNote(note).map(line =>
    line.kind === 'blank' ? '<div style="height:.6em"></div>'
      : line.kind === 'bullet' ? `<div>• ${htmlInline(line.parts)}</div>`
        : line.kind === 'todo' ? `<div>${line.done ? '☑' : '☐'} ${htmlInline(line.parts)}</div>`
          : `<div>${htmlInline(line.parts)}</div>`).join('')
}
