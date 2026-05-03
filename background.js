const CACHE_EXPIRY_MS = 30 * 60 * 1000;

async function summarizeWithAI(title, content) {
  const stored = await chrome.storage.local.get(['apiKey']);
  const apiKey = stored.apiKey;

  if (!apiKey) {
    throw new Error('No API key configured. Please add your Cohere API key.');
  }

  const truncated = content.slice(0, 3000);

  const response = await fetch('https://api.cohere.com/v2/chat', {
    method: 'POST',
    headers: {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer ' + apiKey
},
    body: JSON.stringify({
  model: 'command-r-08-2024',
  messages: [
    {
      role: 'user',
      content: `Summarize this webpage clearly and concisely.

Page Title: ${title}

Page Content:
${truncated}

Provide your response in exactly this format:
SUMMARY:
[Write 2-3 sentences summarizing the main point]

KEY INSIGHTS:
- [First key insight]
- [Second key insight]
- [Third key insight]

READING TIME:
[X] minute read`
    }
      ]
    })
  });

  const rawText = await response.text();
  console.log('Cohere response:', rawText);

  let data;
  try {
    data = JSON.parse(rawText);
  } catch(e) {
    throw new Error('Invalid response from API');
  }

  if (!response.ok) {
    throw new Error(data.message || data.error || 'API request failed');
  }

  const text = data.message?.content?.[0]?.text;
  if (!text) throw new Error('No response from AI');
  return text;
}

function parseAIResponse(raw) {
  const summaryMatch = raw.match(/SUMMARY:\n([\s\S]*?)(?=\nKEY INSIGHTS:|$)/);
  const insightsMatch = raw.match(/KEY INSIGHTS:\n([\s\S]*?)(?=\nREADING TIME:|$)/);
  const readingMatch = raw.match(/READING TIME:\n([\s\S]*?)$/);

  const summary = summaryMatch?.[1]?.trim() || raw.trim();
  const insightsRaw = insightsMatch?.[1]?.trim() || '';
  const readingTime = readingMatch?.[1]?.trim() || '2 minute read';

  const insights = insightsRaw
    .split('\n')
    .map(line => line.replace(/^[•\-\*]\s*/, '').trim())
    .filter(Boolean);

  return { summary, insights, readingTime };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'summarize') {
    const { title, content, url } = request.data;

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

        chrome.storage.local.set({
          [url]: { result, timestamp: now }
        });

        sendResponse({ success: true, result, fromCache: false });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    });

    return true;
  }

  if (request.action === 'clearCache') {
    chrome.storage.local.clear(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});