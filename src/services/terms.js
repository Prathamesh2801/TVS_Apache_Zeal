// T&C wording and PDF come from public/config.js (editable on the server); these are the fallbacks.
export const TERMS = {
  TEXT: 'I agree to the',
  LINK_TEXT: 'Terms & Conditions',
  PDF: './terms.pdf',
  ...window.APP_CONFIG?.TERMS,
}

// The reader page (pdf.js is big, so it's a separate chunk). The form preloads it, so opening the
// T&C doesn't flash an empty screen while it downloads.
export const loadTermsPage = () => import('../pages/TermsPage')

// The registration form while the rider reads the T&C (#/terms unmounts it). In memory only: a
// refresh, or a successful submit, clears it, so the next rider never sees it.
export const draft = { name: '', phone: '', agreed: false }
export const clearDraft = () => Object.assign(draft, { name: '', phone: '', agreed: false })
