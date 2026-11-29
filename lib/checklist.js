// Project checklist for a website build: what has to be in place before launch.
// Stored on the client as `client.checklist` = [{ id, group, label, hint, done, skip, note, doneAt }].

const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16) })

export const WEB_SECTIONS = [
  { group: 'Kickoff', items: [
    ['Contract signed', 'Signed by the client and countersigned'],
    ['Deposit paid', 'First payment received'],
    ['Questionnaire answered', 'Goals, audience and competitors'],
  ] },
  { group: 'Domain & hosting', items: [
    ['Domain', 'Registered in the client\'s name. Note the registrar and renewal date'],
    ['DNS access', 'Able to point the domain to the new site'],
    ['Hosting', 'Server or platform set up and running'],
    ['SSL certificate', 'Site opens securely (https)'],
  ] },
  { group: 'Email', items: [
    ['Business email', 'Mailboxes such as hello@theirdomain.com'],
    ['Email API', 'Sending service connected (for example Resend) for forms and notifications'],
    ['Email DNS records', 'SPF, DKIM and DMARC added so email isn\'t marked as spam'],
    ['Contact form tested', 'A test message reaches the client\'s inbox'],
  ] },
  { group: 'Payments & integrations', items: [
    ['Stripe', 'Payments set up: account, live keys, webhook and one real test payment'],
    ['Omnia (SaaS)', 'The client\'s account or app is set up on Omnia, if the project uses it'],
    ['PiBase (BaaS)', 'A backend project is created on PiBase (database, keys, login), if the project needs one'],
  ] },
  { group: 'Design & content', items: [
    ['Template', 'Design direction or template chosen and approved'],
    ['Logo & brand files', 'Logo, colors and fonts received'],
    ['Copy & photos', 'Page text and images received'],
    ['Sitemap approved', 'Pages and menu agreed'],
  ] },
  { group: 'Launch', items: [
    ['Staging review', 'Client has reviewed and approved the draft site'],
    ['Analytics & Search Console', 'Tracking installed and the site submitted to Google'],
    ['Google Business Profile', 'Claimed or updated with the new website'],
    ['SEO basics', 'Page titles, descriptions and sitemap'],
    ['Mobile & speed check', 'Tested on phone and desktop'],
    ['Backups', 'Automatic backups are on'],
    ['Final invoice paid', 'Balance received'],
    ['Go live', 'Domain switched to the new site'],
    ['Handoff', 'Logins, short training and support plan'],
  ] },
]

// Your own products. SaaS = software customers subscribe to (Omnia). BaaS = a
// backend platform other developers build on (PiBase).
export const SAAS_SECTIONS = [
  { group: 'Product & legal', items: [
    ['Name checked', 'Product name chosen and not already taken'],
    ['Terms of Service', 'Written and linked at sign-up and in the footer'],
    ['Privacy Policy', 'Says what data you store and who processes it'],
    ['Business entity & bank account', 'The account that receives subscription payments'],
  ] },
  { group: 'Domain & hosting', items: [
    ['Domain', 'Main domain plus an app address such as app.yourdomain.com'],
    ['DNS', 'Records for the website, the app and email'],
    ['Hosting', 'Servers or platform that run the app in production'],
    ['SSL certificate', 'Everything opens securely (https)'],
    ['Staging copy', 'A safe copy to test changes before they go live'],
    ['Backups', 'Automatic database backups, and a restore you have tried'],
  ] },
  { group: 'Email', items: [
    ['Business email', 'support@ and hello@ mailboxes'],
    ['Email API', 'Sending service for sign-up, password reset and receipts'],
    ['Email DNS records', 'SPF, DKIM and DMARC so email is not marked as spam'],
  ] },
  { group: 'Billing', items: [
    ['Payment processor', 'Stripe live keys, webhook and one real test payment'],
    ['Pricing plans & free trial', 'Plans, prices and what each one includes'],
    ['Receipts & invoices', 'Customers get a receipt after every payment'],
    ['Sales tax', 'Set up where you are required to collect it'],
    ['Cancel & refund flow', 'Customers can cancel without emailing you'],
  ] },
  { group: 'Product', items: [
    ['Sign-up, login & password reset', 'Works on phone and desktop'],
    ['Onboarding', 'A first-time screen or checklist for new customers'],
    ['Template & design system', 'Consistent look across the app and the website'],
    ['Roles & permissions', 'Who can see and change what inside an account'],
    ['Admin dashboard', 'See customers, usage and failed payments'],
  ] },
  { group: 'Operations', items: [
    ['Error monitoring', 'You are told when something breaks'],
    ['Uptime monitoring', 'You are told when the app is down'],
    ['Analytics', 'Sign-ups, activation and cancellations'],
    ['Support inbox & help pages', 'Where customers go with questions'],
    ['Status page', 'A public page for outages'],
  ] },
  { group: 'Launch', items: [
    ['Landing & pricing page', 'Explains the product and what it costs'],
    ['Beta customers', 'A few real users trying it before launch'],
    ['Launch announcement', 'Email, social and any directories'],
    ['Feedback loop', 'A simple way to collect and act on feedback'],
  ] },
]

export const BAAS_SECTIONS = [
  { group: 'Product & legal', items: [
    ['Name & logo', 'Brand and domain agreed'],
    ['Terms of Service', 'Written and accepted at sign-up'],
    ['Privacy Policy & data terms', 'For customers who store their own users\' data on the platform'],
    ['Uptime promise (SLA)', 'What you commit to, and what happens when you miss it'],
  ] },
  { group: 'Domain & hosting', items: [
    ['Domain', 'Main site, console and API addresses'],
    ['DNS', 'Records for the API (such as api.yourdomain.com), console and email'],
    ['Servers', 'Production machines or containers running the platform'],
    ['SSL certificate', 'Wildcard certificate if each project gets its own address'],
    ['Capacity', 'Enough memory, disk and CPU for the projects you host'],
    ['Staging copy', 'A safe copy to test platform upgrades'],
  ] },
  { group: 'Platform', items: [
    ['Project creation', 'A new project gets its own database, keys and address automatically'],
    ['Authentication service', 'Sign-up, login and tokens for your customers\' apps'],
    ['File storage', 'Uploads with access rules'],
    ['Realtime', 'Live updates working end to end'],
    ['API keys & rate limits', 'Public and secret keys, limits against abuse'],
    ['Row-level security defaults', 'New tables are locked down unless opened on purpose'],
    ['Backups & restore', 'Per-project backups, and a restore you have tried'],
    ['Upgrades & migrations', 'A safe way to update the platform without breaking projects'],
    ['Admin console', 'See every project, its usage and its health'],
    ['SDK & client library', 'Works with supabase-js as promised'],
    ['Docs & example apps', 'Quick start plus a sample app developers can copy'],
  ] },
  { group: 'Email', items: [
    ['Business email', 'support@ and hello@ mailboxes'],
    ['Email API', 'Sends sign-up confirmations and password resets for the platform'],
    ['Email DNS records', 'SPF, DKIM and DMARC'],
  ] },
  { group: 'Billing', items: [
    ['Payment processor', 'Stripe live keys, webhook and one real test payment'],
    ['Plans & limits', 'Free tier and paid tiers with clear limits'],
    ['Usage metering', 'Database size, storage and requests measured per project'],
    ['Invoices & receipts', 'Sent automatically'],
    ['Free-tier abuse limits', 'Stops spam and crypto-mining projects'],
  ] },
  { group: 'Operations', items: [
    ['Monitoring & alerts', 'CPU, memory, disk and database health with alerts'],
    ['Logs', 'Kept and searchable'],
    ['Security review', 'Passwords, keys and open ports checked'],
    ['Incident plan', 'What you do and tell customers when something is down'],
    ['Status page', 'A public page for outages'],
    ['Support inbox', 'Where developers go with questions'],
  ] },
  { group: 'Launch', items: [
    ['Landing & pricing page', 'Explains the platform and what it costs'],
    ['Early customers', 'A few real projects running on it'],
    ['Launch announcement', 'Developer communities, email and social'],
  ] },
]

export const OTHER_SECTIONS = [
  { group: 'Setup', items: [
    ['Domain', 'Registered and pointed at the app'],
    ['Hosting', 'Where it runs'],
    ['Business email', 'A mailbox for support'],
    ['Email API', 'Sending service for app emails'],
    ['Template', 'Design chosen and applied'],
  ] },
  { group: 'Launch', items: [
    ['Terms & privacy', 'Written and linked'],
    ['Payments', 'Set up and tested'],
    ['Go live', 'Public and announced'],
  ] },
]

export const APP_KINDS = { saas: { label: 'SaaS', sections: SAAS_SECTIONS }, baas: { label: 'BaaS', sections: BAAS_SECTIONS }, other: { label: 'App', sections: OTHER_SECTIONS } }

const build = sections => sections.flatMap(section => section.items.map(([label, hint]) => ({ id: uid(), group: section.group, label, hint, done: false, skip: false, note: '', doneAt: null })))
export const newChecklist = () => build(WEB_SECTIONS)

// Default steps for a kind of checklist ('web' | 'saas' | 'baas' | 'other'), flat.
export function templateItems(kind) {
  const sections = kind === 'web' ? WEB_SECTIONS : (APP_KINDS[kind] || APP_KINDS.other).sections
  return sections.flatMap(section => section.items.map(([label, hint]) => ({ group: section.group, label, hint })))
}

// Default steps that are not in this list yet (compared by section + name).
export function missingFromTemplate(list, template) {
  const have = new Set((Array.isArray(list) ? list : []).map(item => `${item.group}|${item.label}`.toLowerCase()))
  return (template || []).filter(t => !have.has(`${t.group}|${t.label}`.toLowerCase()))
}
export const newAppChecklist = kind => build((APP_KINDS[kind] || APP_KINDS.other).sections)

export const isComplete = item => !!(item.done || item.skip)

export function checklistProgress(list) {
  const items = Array.isArray(list) ? list : []
  const finished = items.filter(isComplete).length
  return { done: finished, total: items.length, pct: items.length ? Math.round(finished / items.length * 100) : 0 }
}

// Items grouped in their original order.
export function groupChecklist(list) {
  const groups = []
  for (const item of Array.isArray(list) ? list : []) {
    let group = groups.find(g => g.name === item.group)
    if (!group) { group = { name: item.group || 'Other', items: [] }; groups.push(group) }
    group.items.push(item)
  }
  return groups
}

export { uid as checklistUid }
