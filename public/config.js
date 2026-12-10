// Runtime config: copied as-is into dist/. Edit it on the server after deploy, no rebuild needed.
window.APP_CONFIG = {
  API_BASE: 'http://192.168.1.88/ministack/TVS_Apache_2026/API',

  // Registration T&C tick box: "<TEXT> <LINK_TEXT>". The link opens PDF in the app's reader.
  // PDF is relative to index.html: drop the file next to it (replace terms.pdf, or point this at another name).
  TERMS: {
    TEXT: 'I agree to the',
    LINK_TEXT: 'Terms & Conditions',
    PDF: './terms.pdf',
  },
}
