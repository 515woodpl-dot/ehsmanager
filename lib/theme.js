// Brand theme for everything clients see: client pages (invoice, quote,
// questionnaire, chat), emails and the booking site. Stored in
// studio_settings.branding (accentColor, backgroundColor, fontTheme, coverImage,
// coverImages, coverLogo). Safe on server and browser.

export const FONT_THEMES = {
  sans: {
    label: 'Sans serif',
    body: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    heading: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  },
  serif: { label: 'Serif', body: "Georgia, 'Times New Roman', serif", heading: "Georgia, 'Times New Roman', serif" },
  elegant: {
    label: 'Elegant',
    body: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    heading: "'Cormorant Garamond', Georgia, serif",
    google: 'Cormorant+Garamond:wght@400;600',
  },
  modern: {
    label: 'Modern',
    body: "'Montserrat', 'Helvetica Neue', Arial, sans-serif",
    heading: "'Montserrat', 'Helvetica Neue', Arial, sans-serif",
    google: 'Montserrat:wght@400;500;600',
  },
}

export const COLOR_PRESETS = [
  { id: 'classic', label: 'Classic', background: '#FFFFFF', accent: '#111110' },
  { id: 'magenta', label: 'Magenta', background: '#FFFFFF', accent: '#CB00C3' },
  { id: 'rose', label: 'Rose', background: '#FFF8F7', accent: '#B9506F' },
  { id: 'sage', label: 'Sage', background: '#F7F8F3', accent: '#5B7754' },
  { id: 'navy', label: 'Navy', background: '#FFFFFF', accent: '#1F3A5F' },
  { id: 'red', label: 'Red', background: '#FFFFFF', accent: '#E4284B' },
]

const HEX = /^#[0-9a-f]{6}$/i
export const MEDIA_URL = /^\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i
export const validHex = (value) => HEX.test(String(value || ''))

// Black or white text, whichever reads better on the colour.
export function textOn(hex) {
  if (!validHex(hex)) return '#ffffff'
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111110' : '#ffffff'
}

// The theme from saved branding (missing values fall back to the classic look).
export function themeOf(branding = {}) {
  const font = FONT_THEMES[branding.fontTheme] ? branding.fontTheme : 'sans'
  const accent = validHex(branding.accentColor) ? branding.accentColor : '#111110'
  return {
    accent,
    accentText: textOn(accent),
    background: validHex(branding.backgroundColor) ? branding.backgroundColor : '#FFFFFF',
    font,
    bodyFont: FONT_THEMES[font].body,
    headingFont: FONT_THEMES[font].heading,
    googleFont: FONT_THEMES[font].google || '',
    coverImage: MEDIA_URL.test(branding.coverImage || '') ? branding.coverImage : '',
  }
}

export const presetFor = (background, accent) =>
  COLOR_PRESETS.find(
    (p) =>
      p.background.toLowerCase() === String(background).toLowerCase() &&
      p.accent.toLowerCase() === String(accent).toLowerCase(),
  )?.id || 'custom'
export const googleFontHref = (family) =>
  family ? `https://fonts.googleapis.com/css2?family=${family}&display=swap` : ''
