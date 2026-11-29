// Project checklist for a website build: what has to be in place before launch.
// Stored on the client as `client.checklist` = [{ id, group, label, hint, done, skip, note, doneAt }].

const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16) })

export const DEFAULT_CHECKLIST = [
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

export function newChecklist() {
  return DEFAULT_CHECKLIST.flatMap(section => section.items.map(([label, hint]) => ({ id: uid(), group: section.group, label, hint, done: false, skip: false, note: '', doneAt: null })))
}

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
