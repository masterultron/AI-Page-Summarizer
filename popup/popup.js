// popup.js — Controls the popup UI

// DOM refs
const setupBox = document.getElementById('setupBox');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKey');
const pageTitle = document.getElementById('pageTitle');
const pageUrl = document.getElementById('pageUrl');
const summarizeBtn = document.getElementById('summarizeBtn');
const loadingState = document.getElementById('loadingState');
const summaryOutput = document.getElementById('summaryOutput');
const summaryText = document.getElementById('summaryText');
const insightsList = document.getElementById('insightsList');
const readingTime = document.getElementById('readingTime');
const errorBox = document.getElementById('errorBox');
const actionRow = document.getElementById('actionRow');
const copyBtn = document.getElementById('copyBtn');
const resetBtn = document.getElementById('resetBtn');
const cacheBadge = document.getElementById('cacheBadge');
const clearCacheBtn = document.getElementById('clearCacheBtn');
const themeToggle = document.getElementById('themeToggle');
const pageInfo = document.getElementById('pageInfo');

// State
let currentTab = null;
let currentSummary = null;

// --- THEME ---
function initTheme() {
  chrome.storage.local.get(['theme'], ({ theme }) => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      themeToggle.textContent = '☀️';
    }
  });
}

themeToggle.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    document.documentElement.removeAttribute('data-theme');
    themeToggle.textContent = '🌙';
    chrome.storage.local.set({ theme: 'light' });
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    themeToggle.textContent = '☀️';
    chrome.storage.local.set({ theme: 'dark' });
  }
});

// --- API KEY ---
function checkApiKey() {
  chrome.storage.local.get(['apiKey'], ({ apiKey }) => {
    if (apiKey) {
      setupBox.classList.add('hidden');
      summarizeBtn.disabled = false;
    } else {
      setupBox.classList.remove('hidden');
      summarizeBtn.disabled = true;
    }
  });
}

saveApiKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) return;
  chrome.storage.local.set({ apiKey: key }, () => {
    apiKeyInput.value = '';
    setupBox.classList.add('hidden');
    summarizeBtn.disabled = false;
    showError('');
  });
});

apiKeyInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveApiKeyBtn.click();
});

// --- HELPERS ---
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function showError(msg) {
  if (msg) {
    errorBox.textContent = msg;
    show(errorBox);
  } else {
    hide(errorBox);
    errorBox.textContent = '';
  }
}

function setLoading(isLoading) {
  if (isLoading) {
    show(loadingState);
    hide(summaryOutput);
    hide(actionRow);
    hide(cacheBadge);
    showError('');
    summarizeBtn.disabled = true;
    summarizeBtn.textContent = '⏳ Summarizing...';
  } else {
    hide(loadingState);
    summarizeBtn.disabled = false;
    summarizeBtn.textContent = '✦ Summarize This Page';
  }
}

function displaySummary(result, fromCache) {
  // Summary
  summaryText.textContent = result.summary;

  // Insights
  insightsList.innerHTML = '';
  result.insights.forEach(insight => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="bullet" aria-hidden="true">•</span> ' +
      document.createTextNode(insight).textContent;
    // Safe text insertion
    li.querySelector('.bullet').insertAdjacentText('afterend', ' ' + insight);
    li.innerHTML = '<span class="bullet" aria-hidden="true">•</span>';
    const text = document.createTextNode(' ' + insight);
    li.appendChild(text);
    insightsList.appendChild(li);
  });

  // Reading time
  readingTime.textContent = '⏱ ' + (result.readingTime || 'Unknown');

  // Cache badge
  if (fromCache) {
    show(cacheBadge);
  } else {
    hide(cacheBadge);
  }

  show(summaryOutput);
  show(actionRow);

  currentSummary = result;
}

// --- PAGE INFO ---
async function loadPageInfo() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tab;
    pageTitle.textContent = tab.title || 'Unknown page';
    pageUrl.textContent = tab.url || '';
  } catch (err) {
    pageTitle.textContent = 'Could not load page info';
  }
}

// --- SUMMARIZE ---
summarizeBtn.addEventListener('click', async () => {
  if (!currentTab) return;

  setLoading(true);
  showError('');

  try {
    // Extract content from page
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: currentTab.id },
      func: () => {
        const selectors = ['article', 'main', '[role="main"]', '.post-content', '.article-content', '.entry-content', '#content', '#main'];
        let mainEl = null;
        for (const sel of selectors) {
          mainEl = document.querySelector(sel);
          if (mainEl) break;
        }
        const sourceEl = mainEl || document.body;
        const clone = sourceEl.cloneNode(true);
        ['nav','header','footer','aside','script','style','noscript'].forEach(tag => {
          clone.querySelectorAll(tag).forEach(el => el.remove());
        });
        const text = (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 8000);
        return { title: document.title, content: text, url: window.location.href };
      }
    });

    if (!result?.result?.content) {
      throw new Error('Could not extract content from this page.');
    }

    // Send to background for AI summarization
    chrome.runtime.sendMessage(
      { action: 'summarize', data: result.result },
      (response) => {
        setLoading(false);
        if (chrome.runtime.lastError) {
          showError('Extension error: ' + chrome.runtime.lastError.message);
          return;
        }
        if (response?.success) {
          displaySummary(response.result, response.fromCache);
        } else {
          showError(response?.error || 'Something went wrong. Please try again.');
        }
      }
    );
  } catch (err) {
    setLoading(false);
    showError(err.message || 'Failed to extract page content.');
  }
});

// --- COPY ---
copyBtn.addEventListener('click', async () => {
  if (!currentSummary) return;
  const text = [
    'SUMMARY:',
    currentSummary.summary,
    '',
    'KEY INSIGHTS:',
    currentSummary.insights.map(i => '• ' + i).join('\n'),
    '',
    'READING TIME:',
    currentSummary.readingTime
  ].join('\n');

  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = '✅ Copied!';
    setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 2000);
  } catch {
    copyBtn.textContent = '❌ Failed';
    setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 2000);
  }
});

// --- RESET ---
resetBtn.addEventListener('click', () => {
  hide(summaryOutput);
  hide(actionRow);
  hide(cacheBadge);
  showError('');
  currentSummary = null;
});

// --- CLEAR CACHE ---
clearCacheBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'clearCache' }, () => {
    clearCacheBtn.textContent = '✅';
    setTimeout(() => { clearCacheBtn.textContent = '🗑️'; }, 1500);
  });
});

// --- INIT ---
initTheme();
checkApiKey();
loadPageInfo();