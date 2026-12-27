export const C = {
  bg: '#F8F0ED', surface: '#FFFFFF', surface2: '#FBF6F4', surface3: '#F4E9E6',
  border: '#EDDFDA', border2: '#DCC8C2',
  text: '#24131A', muted: '#75606A', faint: '#A8949C',
  // Brand: taken from elliesheartstrings.com (blush rose on warm black)
  brand: '#AD4A5C', brandSoft: '#F9E3E3', blush: '#E39A98', wine: '#2B141D', gold: '#B07D2B',
  green: '#1E6B45', greenBg: '#DFF1E6',
  amber: '#835300', amberBg: '#FCEBC2',
  red: '#991F1F', redBg: '#FDECEA',
  blue: '#24539C', blueBg: '#E0EAFA',
  purple: '#6A3D8F', purpleBg: '#EFE3F7',
}

export const badge = (type) => {
  const map = {
    inquiry: [C.purpleBg, C.purple], booked: [C.blueBg, C.blue],
    postpro: [C.amberBg, C.amber], done: [C.greenBg, C.green],
    paid: [C.greenBg, C.green], partial: [C.amberBg, C.amber],
    unpaid: [C.redBg, C.red], signed: [C.greenBg, C.green],
    pending: [C.amberBg, C.amber], confirmed: [C.greenBg, C.green],
    lead: [C.purpleBg, C.purple], client: [C.blueBg, C.blue], other: [C.surface3, C.muted],
  }
  const [bg, color] = map[type?.toLowerCase()] || [C.surface3, C.muted]
  return { display: 'inline-flex', alignItems: 'center', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 500, background: bg, color, whiteSpace: 'nowrap', letterSpacing: '0.01em' }
}

export const T = {
  // Layout
  layout: { display: 'flex', minHeight: '100vh', background: C.bg },
  sidebar: { width: 220, background: C.surface, borderRight: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', position: 'fixed', top: 0, left: 0, bottom: 0, zIndex: 20 },
  main: { marginLeft: 220, flex: 1, padding: '36px 44px', minHeight: '100vh' },
  // Typography
  pageTitle: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 34, fontWeight: 600, letterSpacing: '-0.4px', color: C.text, lineHeight: 1.1 },
  pageSub: { fontSize: 13, color: C.muted, marginTop: 4, fontWeight: 300 },
  pageHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 28 },
  sectionTitle: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 19, fontWeight: 600, color: C.text, marginBottom: 12 },
  // Cards
  card: { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '22px 26px', boxShadow: '0 10px 32px rgba(30,24,20,0.07)' },
  cardSm: { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px 16px', boxShadow: '0 6px 20px rgba(30,24,20,0.06)' },
  // Metrics
  metricStrip: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', marginBottom: 28 },
  metricCell: (last) => ({ background: C.surface, padding: '20px 24px', borderRight: last ? 'none' : `1px solid ${C.border}` }),
  metricLabel: { fontSize: 13, fontWeight: 500, color: C.muted, marginBottom: 6 },
  metricValue: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 36, fontWeight: 600, letterSpacing: '-0.6px', color: C.text },
  metricSub: { fontSize: 11, color: C.faint, marginTop: 5 },
  // Rows
  dataRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '13px 0', borderBottom: `1px solid ${C.border}` },
  // Avatar
  avatar: (size = 36) => ({ width: size, height: size, borderRadius: '50%', background: C.surface3, color: C.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 500, fontSize: Math.max(10, size * 0.33), flexShrink: 0 }),
  // Buttons
  btn: { padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.border2}`, background: C.surface, color: C.text, fontSize: 13, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', letterSpacing: '-0.1px', whiteSpace: 'nowrap' },
  btnPrimary: { padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.brand}`, background: C.brand, color: '#fff', fontSize: 13, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', letterSpacing: '-0.1px', whiteSpace: 'nowrap' },
  btnSm: { padding: '5px 11px', borderRadius: 6, border: `1px solid ${C.border2}`, background: C.surface, color: C.text, fontSize: 12, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' },
  btnGhost: { padding: '4px 8px', borderRadius: 6, border: 'none', background: 'transparent', color: C.muted, fontSize: 12, cursor: 'pointer' },
  btnDanger: { padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.red}`, background: C.redBg, color: C.red, fontSize: 13, fontWeight: 500, cursor: 'pointer' },
  // Forms
  formGroup: { marginBottom: 16 },
  formLabel: { display: 'block', fontSize: 12.5, fontWeight: 600, color: C.muted, marginBottom: 6 },
  formInput: { width: '100%', padding: '9px 12px', border: `1px solid ${C.border2}`, borderRadius: 8, background: C.surface, color: C.text, outline: 'none', fontFamily: 'inherit', fontSize: 14, transition: 'border-color 0.15s' },
  formRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  // Modal
  overlay: { position: 'fixed', inset: 0, background: 'rgba(24,20,18,0.38)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modal: { background: C.surface, borderRadius: 16, padding: 30, width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.12)' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 26, fontWeight: 600, letterSpacing: '-0.3px', color: C.text },
  modalFooter: { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.border}` },
  // Toast
  toast: { position: 'fixed', bottom: 'calc(28px + env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', boxSizing: 'border-box', width: 'max-content', maxWidth: 'calc(100vw - 32px)', textAlign: 'center', lineHeight: 1.4, wordBreak: 'break-word', background: C.text, color: '#fff', padding: '10px 20px', borderRadius: 22, fontSize: 13, fontWeight: 500, zIndex: 300, boxShadow: '0 8px 30px rgba(0,0,0,0.16)' },
  // Nav
  navSection: { fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.faint, padding: '18px 22px 6px' },
  navItem: (active) => ({ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', margin: '1px 8px', borderRadius: 8, color: active ? C.text : C.muted, fontWeight: active ? 500 : 400, fontSize: 13.5, background: active ? C.surface3 : 'transparent', cursor: 'pointer', transition: 'all 0.1s' }),
  navBadge: { marginLeft: 'auto', background: C.blush, color: C.wine, fontSize: 10, fontWeight: 500, borderRadius: 20, padding: '1px 6px', minWidth: 16, textAlign: 'center' },
  // Inbox
  msgBubble: (out) => ({ padding: '10px 14px', borderRadius: 12, maxWidth: '72%', fontSize: 13.5, lineHeight: 1.55, marginBottom: 6, alignSelf: out ? 'flex-end' : 'flex-start', background: out ? C.brand : C.surface2, color: out ? '#fff' : C.text, borderBottomRightRadius: out ? 3 : 12, borderBottomLeftRadius: out ? 12 : 3 }),
  // Progress
  progress: { height: 3, background: C.surface3, borderRadius: 2, overflow: 'hidden', marginTop: 8 },
}
