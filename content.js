// content.js — Extracts readable content from the page

function extractPageContent() {
  const title = document.title || '';

  // Try to get main article content first
  const selectors = [
    'article',
    'main',
    '[role="main"]',
    '.post-content',
    '.article-content',
    '.entry-content',
    '.content',
    '#content',
    '#main'
  ];

  let mainEl = null;
  for (const selector of selectors) {
    mainEl = document.querySelector(selector);
    if (mainEl) break;
  }

  // Fallback to body if no main content found
  const sourceEl = mainEl || document.body;

  // Clone to avoid mutating the page
  const clone = sourceEl.cloneNode(true);

  // Remove noise elements
  const noiseSelectors = [
    'nav', 'header', 'footer', 'aside',
    'script', 'style', 'noscript',
    '.nav', '.navbar', '.sidebar', '.footer',
    '.advertisement', '.ads', '.cookie-banner',
    '[aria-hidden="true"]'
  ];

  noiseSelectors.forEach(sel => {
    clone.querySelectorAll(sel).forEach(el => el.remove());
  });

  // Get clean text
  const text = clone.innerText || clone.textContent || '';

  // Trim and limit to 8000 chars to stay within AI token limits
  const cleaned = text
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 8000);

  return { title, content: cleaned, url: window.location.href };
}

// Listen for messages from popup/background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'extractContent') {
    try {
      const data = extractPageContent();
      sendResponse({ success: true, data });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }
  return true; // Keep message channel open
});