// background.js — Service worker: handles AI API calls securely

const CACHE_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes

async function summarizeWithAI(title, content) {
  const stored = await chrome.storage.local.get(['apiKey']);
  const apiKey = stored.apiKey;

  if (!apiKey) {
    throw new Error('No API key configured. Please add your Hugging Face API token.');
  }

  // Truncate content to fit model limits
  const truncated = content.slice(0, 2000);
  const prompt = `Summarize this webpage titled "${title}":\n\n${truncated}\n\nProvide:\nSUMMARY:\n[2-3 sentence summary]\n\nKEY INSIGHTS:\n• [insight 1]\n• [insight 2]\n• [insight 3]\n\nREADING TIME:\n[X] minute read`;

  const response = await fetch(
    'https://router.huggingface.co/hf-inference/models/facebook/bart-large-cnn',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
     body: JSON.stringify({
  inputs: `${title}. ${truncated}`,
  parameters: {
    max_length: 300,
    min_length: 100,
    do_sample: false
  }
})
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error('API Error: ' + response.status + ' - ' + text.slice(0, 200));
  }

  const rawText = await response.text();
console.log('HF Response:', rawText);
let data;
try {
  data = JSON.parse(rawText);
} catch(e) {
  throw new Error('Invalid response: ' + rawText.slice(0, 200));
}

  const text = Array.isArray(data)
  ? data[0]?.summary_text
  : data?.summary_text;

  if (!text) throw new Error('No response from AI');
  return text;
}

function parseAIResponse(raw) {
  // Handle plain summarization output from BART
  const sentences = raw.split(/(?<=[.!?])\s+/).filter(Boolean);

  const summary = sentences.slice(0, 3).join(' ').trim();

  const insights = sentences.slice(0, 5).map(s => s.trim()).filter(Boolean);

  const wordCount = raw.split(/\s+/).length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200)) + ' minute read';

  return { summary, insights, readingTime };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'summarize') {
    const { title, content, url } = request.data;

    // Check cache first
    chrome.storage.local.get([url], async (cached) => {
      const cachedEntry = cached[url];
      const now = Date.now();

      if (cachedEntry && (now - cachedEntry.timestamp) < CACHE_EXPIRY_MS) {
        sendResponse({ success: true, result: cachedEntry.result, fromCache: true });
        return;
      }

      try {
        const raw = await summarizeWithAI(title, content);
        const result = parseAIResponse(raw);

        // Cache the result
        chrome.storage.local.set({
          [url]: { result, timestamp: now }
        });

        sendResponse({ success: true, result, fromCache: false });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    });

    return true; // Keep channel open for async response
  }

  if (request.action === 'clearCache') {
    chrome.storage.local.clear(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});