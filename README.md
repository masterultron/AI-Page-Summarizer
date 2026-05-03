# AI Page Summarizer — Chrome Extension

A Chrome Extension (Manifest V3) that extracts content from any webpage and summarizes it using Google Gemini AI.

## Features
- One-click page summarization
- Bullet-point key insights
- Estimated reading time
- Summary caching per URL (30 min)
- Dark/light mode toggle
- Copy summary to clipboard
- No API key exposure — all AI calls happen in background service worker

## Setup Instructions

### 1. Get a Gemini API Key
- Go to https://aistudio.google.com/app/apikey
- Click "Create API Key"
- Copy the key

### 2. Install the Extension
- Open Chrome and go to `chrome://extensions/`
- Enable "Developer mode" (top right toggle)
- Click "Load unpacked"
- Select the `ai-page-summarizer` folder

### 3. Configure API Key
- Click the extension icon in Chrome toolbar
- Enter your Gemini API key in the setup field
- Click Save

### 4. Use It
- Navigate to any article or webpage
- Click the extension icon
- Click "Summarize This Page"

## Architecture
manifest.json        — Extension config (Manifest V3)
background.js        — Service worker: AI API calls, caching
content.js           — Page content extraction
popup/
popup.html         — UI structure
popup.css          — Styles with dark mode
popup.js           — UI logic and Chrome messaging
icons/               — Extension icons

## AI Integration
Uses Google Gemini 1.5 Flash via REST API.
API key is stored in chrome.storage.local (device only, never sent anywhere except Gemini).
All API calls are made from background.js (service worker), never from content scripts or popup.

## Security Decisions
- API key stored in chrome.storage.local, never hardcoded
- No API key in content scripts or popup
- Content sanitized before injection
- Minimal permissions: activeTab, storage, scripting only

## Trade-offs
- Gemini Flash used for speed and cost efficiency
- Content limited to 8000 chars to stay within token limits
- Cache expires after 30 minutes to balance freshness vs API calls
- No remote backend needed — fully client-side except AI calls

## Demo Video
https://www.instagram.com/s/aGlnaGxpZ2h0OjE4MDc4MTkzOTQ2MTk2NTU3?story_media_id=3889121784830105516&igsh=MW54aW1pdWt3ZW5vbA==