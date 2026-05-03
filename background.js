// background.js — Service worker: handles AI API calls securely

const CACHE_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes

async function summarizeWithAI(title, content) {
  const stored = await chrome.storage.local.get(['apiKey']);
  const apiKey = stored.apiKey;

  if (!apiKey) {
    throw new Error('No API key configured. Please add your Claude API key.');
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `You are a helpful assistant that summarizes web pages clearly and concisely.

Page Title: ${title}

Page Content:
${content}

Please provide:
1. A brief summary (2-3 sentences)
2. Key insights (3-5 bullet points)
3. Estimated reading time for the original content

Format your response exactly like this:
SUMMARY:
[your summary here]

KEY INSIGHTS:
- [insight 1]
- [insight 2]
- [insight 3]

READING TIME:
[X] minute read`
        }
      ]
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'AI API request failed');
  }

  const data = await response.json();
  const text = data.content?.[0]?.text;

  if (!text) throw new Error('No response from AI');
  return text;
}

function parseAIResponse(raw) {
  const summaryMatch = raw.match(/SUMMARY:\n([\s\S]*?)(?=\nKEY INSIGHTS:|$)/);
  const insightsMatch = raw.match(/KEY INSIGHTS:\n([\s\S]*?)(?=\nREADING TIME:|$)/);
  const readingMatch = raw.match(/READING TIME:\n([\s\S]*?)$/);

  const summary = summaryMatch?.[1]?.trim() || raw;
  const insightsRaw = insightsMatch?.[1]?.trim() || '';
  const readingTime = readingMatch?.[1]?.trim() || '';

  const insights = insightsRaw
    .split('\n')
    .map(line => line.replace(/^[•\-\*]\s*/, '').trim())
    .filter(Boolean);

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