import { useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { resizeToJpeg } from './PhotoField'
import { COLOR_PRESETS, FONT_THEMES, googleFontHref, presetFor, textOn, themeOf, validHex } from '../lib/theme'

// Settings → Branding: colours, font, cover logo and cover photo for everything
// clients see (documents, emails, booking site), with a live preview.
// Saved in branding: accentColor, backgroundColor, fontTheme, coverLogo,
// coverImage (the default) and coverImages (the gallery).
const label = { fontSize: 15, fontWeight: 600, margin: '0 0 10px' }
const box = { border: `1px solid ${C.border}`, borderRadius: 10, background: '#fff' }

export function BrandingTheme({ branding, setBranding, resizeLogo, toast, saveButton }) {
  const theme = themeOf(branding)
  const [previewTab, setPreviewTab] = useState('documents')
  const [uploading, setUploading] = useState(false)
  const coverRef = useRef(null),
    coverLogoRef = useRef(null)
  const set = (patch) => setBranding({ ...branding, ...patch })
  const gallery = Array.isArray(branding.coverImages) ? branding.coverImages : []
  const preset = presetFor(theme.background, theme.accent)

  const uploadCover = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const blob = await resizeToJpeg(file, 2000)
      const {
        data: { session },
      } = await pibase.auth.getSession()
      const r = await fetch('/api/media-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${session?.access_token || ''}` },
        body: blob,
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || 'Upload failed')
      set({ coverImages: [body.url, ...gallery].slice(0, 16), coverImage: body.url })
      toast('Photo added. Save to use it.')
    } catch (err) {
      toast(err.message)
    }
    setUploading(false)
  }
  const uploadCoverLogo = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      set({ coverLogo: await resizeLogo(file) })
    } catch (err) {
      toast(err.message)
    }
  }
  const removeCover = (url) =>
    set({
      coverImages: gallery.filter((u) => u !== url),
      coverImage: branding.coverImage === url ? '' : branding.coverImage,
    })

  const colorInput = (field, title, value) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 160px' }}>
      <input
        type="color"
        value={value}
        onChange={(e) => set({ [field]: e.target.value.toUpperCase() })}
        aria-label={title}
        style={{
          width: 52,
          height: 52,
          border: `1px solid ${C.border}`,
          borderRadius: '50%',
          padding: 0,
          background: 'none',
          cursor: 'pointer',
          overflow: 'hidden',
        }}
      />
      <span>
        <span style={{ display: 'block', fontSize: 13, color: C.muted }}>{title}</span>
        <input
          value={value}
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value.trim()
            set({ [field]: v.startsWith('#') ? v.toUpperCase() : `#${v.toUpperCase()}` })
          }}
          style={{
            border: 'none',
            fontSize: 17,
            width: 96,
            padding: 0,
            color: validHex(value) ? C.text : C.red,
            fontFamily: 'inherit',
            background: 'transparent',
          }}
        />
      </span>
    </label>
  )

  return (
    <div
      className="branding-theme"
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 28, alignItems: 'start' }}
    >
      <div>
        <div style={label}>Color theme</div>
        <div style={{ ...box, marginBottom: 24 }}>
          <div style={{ display: 'flex', gap: 16, padding: 18, flexWrap: 'wrap' }}>
            {colorInput('backgroundColor', 'Background', branding.backgroundColor || theme.background)}
            {colorInput('accentColor', 'Accent', branding.accentColor || theme.accent)}
          </div>
          <select
            aria-label="Color theme"
            value={preset}
            onChange={(e) => {
              const p = COLOR_PRESETS.find((x) => x.id === e.target.value)
              if (p) set({ backgroundColor: p.background, accentColor: p.accent })
            }}
            style={{
              ...T.formInput,
              border: 'none',
              borderTop: `1px solid ${C.border}`,
              borderRadius: '0 0 10px 10px',
              fontSize: 15,
              padding: '12px 18px',
            }}
          >
            <option value="custom" disabled={preset !== 'custom'}>
              Custom
            </option>
            {COLOR_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div style={label}>Font theme</div>
        <div style={{ ...box, marginBottom: 24 }}>
          {theme.googleFont && <link rel="stylesheet" href={googleFontHref(theme.googleFont)} />}
          <div style={{ padding: 18 }}>
            <div style={{ fontFamily: theme.headingFont, fontSize: 19, marginBottom: 10 }}>
              Your invoice is due by{' '}
              {new Date(Date.now() + 14 * 864e5).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
            <div style={{ fontFamily: theme.bodyFont, fontSize: 13, fontWeight: 600, letterSpacing: '0.12em' }}>
              PAY NOW
            </div>
          </div>
          <select
            aria-label="Font theme"
            value={theme.font}
            onChange={(e) => set({ fontTheme: e.target.value })}
            style={{
              ...T.formInput,
              border: 'none',
              borderTop: `1px solid ${C.border}`,
              borderRadius: '0 0 10px 10px',
              fontSize: 15,
              padding: '12px 18px',
            }}
          >
            {Object.entries(FONT_THEMES).map(([id, f]) => (
              <option key={id} value={id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div style={label}>Cover logo</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => coverLogoRef.current.click()}
            aria-label="Upload cover logo"
            style={{
              width: 130,
              height: 130,
              border: `1px dashed ${C.border2}`,
              borderRadius: 8,
              background: branding.coverLogo ? '#3a3a38' : C.surface2,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              padding: 8,
            }}
          >
            {branding.coverLogo ? (
              <img src={branding.coverLogo} alt="" style={{ maxWidth: '100%', maxHeight: '100%' }} />
            ) : (
              <span style={{ fontSize: 26, color: C.faint }}>＋</span>
            )}
          </button>
          {branding.coverLogo && (
            <button type="button" style={{ ...T.btnSm, color: C.red }} onClick={() => set({ coverLogo: '' })}>
              Remove
            </button>
          )}
          <input
            ref={coverLogoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={uploadCoverLogo}
          />
        </div>
        <p style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, margin: '0 0 24px' }}>
          Shown on the cover photo. A white or light logo on a transparent background (PNG) works best. Without one,
          your normal logo is used.
        </p>

        <div style={label}>Default cover image</div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <button
            type="button"
            onClick={() => set({ coverImage: '' })}
            title="No cover photo"
            style={{
              aspectRatio: '1',
              border: !theme.coverImage ? `3px solid ${C.green}` : `1px solid ${C.border}`,
              borderRadius: 6,
              background: '#fff',
              cursor: 'pointer',
              fontSize: 12,
              color: C.muted,
            }}
          >
            No cover
          </button>
          {gallery.map((url) => (
            <div key={url} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => set({ coverImage: url })}
                aria-label="Use this cover photo"
                style={{
                  width: '100%',
                  aspectRatio: '1',
                  padding: 0,
                  border: theme.coverImage === url ? `3px solid ${C.green}` : `1px solid ${C.border}`,
                  borderRadius: 6,
                  background: `#ddd url(${JSON.stringify(url)}) center / cover`,
                  cursor: 'pointer',
                }}
              />
              <button
                type="button"
                onClick={() => removeCover(url)}
                aria-label="Remove this photo"
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(0,0,0,.55)',
                  color: '#fff',
                  fontSize: 12,
                  cursor: 'pointer',
                  lineHeight: '22px',
                  padding: 0,
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={uploading}
            onClick={() => coverRef.current.click()}
            style={{
              aspectRatio: '1',
              border: `1px dashed ${C.border2}`,
              borderRadius: 6,
              background: C.surface2,
              cursor: 'pointer',
              fontSize: 12,
              color: C.muted,
            }}
          >
            {uploading ? 'Uploading…' : '＋ Add photo'}
          </button>
          <input ref={coverRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={uploadCover} />
        </div>
        <p style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, margin: '0 0 18px' }}>
          Shown behind your logo at the top of invoices, quotes, questionnaires, chat, emails and the booking page. Wide
          photos work best.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{saveButton}</div>
      </div>

      <div style={{ background: C.surface2, borderRadius: 12, padding: '18px 18px 22px', position: 'sticky', top: 12 }}>
        <div style={{ display: 'flex', gap: 22, marginBottom: 16, flexWrap: 'wrap' }}>
          {[
            ['documents', 'Documents'],
            ['email', 'Email'],
            ['booking', 'Booking Site'],
          ].map(([id, text]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreviewTab(id)}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: `2px solid ${previewTab === id ? C.green : 'transparent'}`,
                padding: '4px 0',
                fontSize: 15,
                color: previewTab === id ? C.text : C.muted,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <Preview tab={previewTab} theme={theme} branding={branding} />
      </div>
      <style jsx>{`@media (max-width: 900px) { .branding-theme { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}

// Mini mock-ups of what clients see, drawn with the current (unsaved) theme.
function Preview({ tab, theme, branding }) {
  const logo = branding.coverLogo || branding.logo
  const name = branding.businessName || 'Your studio'
  const bar = (w, h = 6, color = '#dedcd8') => (
    <div style={{ width: w, height: h, background: color, borderRadius: 2 }} />
  )
  const hero = (lines, height = 150) =>
    theme.coverImage ? (
      <div
        style={{
          height,
          backgroundColor: '#3a3a38',
          backgroundImage: `linear-gradient(rgba(0,0,0,.38), rgba(0,0,0,.38)), url(${JSON.stringify(theme.coverImage)})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          color: '#fff',
          textAlign: 'center',
          padding: '16px 12px',
          boxSizing: 'border-box',
        }}
      >
        {logo ? (
          <img src={logo} alt="" style={{ maxHeight: 40, maxWidth: 120, display: 'block', margin: '0 auto 8px' }} />
        ) : (
          <div style={{ fontFamily: theme.headingFont, fontSize: 15, marginBottom: 8 }}>{name}</div>
        )}
        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              fontSize: i ? 10.5 : 11.5,
              fontWeight: i ? 400 : 600,
              lineHeight: 1.5,
              textShadow: '0 1px 4px rgba(0,0,0,.5)',
            }}
          >
            {l}
          </div>
        ))}
      </div>
    ) : (
      <div style={{ padding: '18px 16px 8px' }}>
        {branding.logo ? (
          <img src={branding.logo} alt="" style={{ maxHeight: 34, maxWidth: 120 }} />
        ) : (
          <div style={{ fontFamily: theme.headingFont, fontSize: 15 }}>{name}</div>
        )}
      </div>
    )
  const button = (text) => (
    <div
      style={{
        background: theme.accent,
        color: textOn(theme.accent),
        textAlign: 'center',
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: '0.12em',
        padding: '9px 0',
        fontFamily: theme.bodyFont,
      }}
    >
      {text}
    </div>
  )
  const due = new Date(Date.now() + 14 * 864e5).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  if (tab === 'email')
    return (
      <div
        style={{
          background: theme.background === '#FFFFFF' ? '#F9F9F8' : theme.background,
          padding: 14,
          fontFamily: theme.bodyFont,
        }}
      >
        <div
          style={{ background: '#fff', borderRadius: 8, overflow: 'hidden', boxShadow: '0 6px 18px rgba(0,0,0,.08)' }}
        >
          {hero([], 110)}
          <div style={{ padding: 18, display: 'grid', gap: 8 }}>
            <div style={{ fontFamily: theme.headingFont, fontSize: 15 }}>Invoice #1001</div>
            <div style={{ fontSize: 11, color: '#555' }}>Hi Jane, please find your invoice details below.</div>
            <div style={{ width: 130 }}>{button('VIEW INVOICE')}</div>
            {bar('70%')}
            {bar('55%')}
            {bar('62%')}
          </div>
        </div>
      </div>
    )
  if (tab === 'booking')
    return (
      <div
        style={{ background: theme.background, fontFamily: theme.bodyFont, boxShadow: '0 6px 18px rgba(0,0,0,.08)' }}
      >
        {theme.coverImage ? (
          hero(['Pick a time that works for you.'], 160)
        ) : (
          <div style={{ textAlign: 'center', padding: '20px 12px' }}>
            {branding.logo && (
              <img
                src={branding.logo}
                alt=""
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  display: 'block',
                  margin: '0 auto 8px',
                }}
              />
            )}
            <div
              style={{
                fontFamily: theme.headingFont,
                fontSize: 13,
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
              }}
            >
              {name}
            </div>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: 14 }}>
          {[0, 1].map((i) => (
            <div key={i} style={{ background: '#fff', border: '1px solid #eee' }}>
              <div style={{ aspectRatio: '3 / 2', background: '#ece8e3' }} />
              <div style={{ padding: 8, display: 'grid', gap: 5 }}>
                {bar('70%', 7, '#cfcbc6')}
                {bar('90%')}
              </div>
            </div>
          ))}
        </div>
        <div style={{ padding: '0 14px 16px' }}>{button('BOOK NOW')}</div>
      </div>
    )
  return (
    <div
      style={{
        background: theme.background === '#FFFFFF' ? '#FAFAF9' : theme.background,
        fontFamily: theme.bodyFont,
        boxShadow: '0 6px 18px rgba(0,0,0,.08)',
        paddingBottom: 18,
      }}
    >
      {hero(['Hi Jane,', `Your payment of $3,125.00 is due on ${due}.`], 170)}
      <div
        style={{
          background: '#fff',
          margin: theme.coverImage ? '-48px 22px 0' : '0 22px',
          position: 'relative',
          padding: 18,
          display: 'grid',
          gap: 10,
          borderRadius: 4,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div style={{ display: 'grid', gap: 5 }}>
            {bar(60)}
            {bar(40)}
          </div>
          <div style={{ display: 'grid', gap: 5, justifyItems: 'end' }}>
            {bar(60)}
            {bar(40)}
            {bar(60)}
          </div>
        </div>
        <div style={{ fontFamily: theme.headingFont, fontSize: 16 }}>Invoice #1001</div>
        {button('PAY NOW')}
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderBottom: '1px solid #eee',
              paddingBottom: 6,
            }}
          >
            {bar(50)}
            <div style={{ display: 'flex', gap: 8 }}>
              {bar(36)}
              {bar(36)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
