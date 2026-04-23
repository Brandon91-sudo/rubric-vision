# Rubric Vision

A Claude-powered visual analyst that applies swappable rubrics to any image.

---

https://github.com/Brandon91-sudo/rubric-vision/raw/main/demo.mp4

---

## What it does

Rubric Vision lets you drop any aerial or overhead image into a browser, pick a classification rubric from a dropdown, and get a structured analysis back from Claude Vision — category, confidence score, step-by-step reasoning, and flagged edge cases. The key design decision is that the business logic lives entirely in JSON rubric files written in plain English, not in code. Claude is the rules engine: you tell it what signals to look for and what the edge cases are, and it applies that judgment to the image. Swap the rubric file and the same tool classifies retail shelves, property conditions, neighborhood types, or anything else you can describe. Non-technical users can add a new category by editing a JSON file — no retraining, no code changes, no model tuning required.

## Why it's interesting

Traditional classifiers require engineers to translate analyst judgment into code: explicit thresholds, conditional logic, brittle heuristics. When the analyst's mental model changes, the code has to change too. Rubric Vision inverts that relationship. The analyst writes the rubric in plain language — signals, edge cases, output schema — and Claude applies it. The tool ships with three aerial-imagery rubrics, but the pattern generalizes to any domain where human experts can articulate what they're looking for. The rubric is the prompt, and the prompt is the product.

## Features

- **Claude Vision classification** — sends images to Claude with a structured rubric prompt and returns category, confidence (0–1), reasoning, and flags
- **Streaming responses (SSE)** — reasoning streams token-by-token as Claude generates it; you watch it think
- **Temperature control** — slider (0.0–1.0, default 0.2) for tuning precision vs. creativity
- **Conversation follow-ups** — ask follow-up questions about the image; conversation history and image are both re-sent each turn
- **Self-grading** — a second Claude call evaluates the original classification against the rubric and returns a 1–10 score with strengths and weaknesses
- **One-click sample loader** — six bundled aerial images load with a single click and auto-select the suggested rubric
- **Excel export** — exports the full session history to a formatted `.xlsx` file with embedded image thumbnails, confidence, reasoning, and flags
- **History panel** — every classification in the session is logged; click any entry to reload the image and result
- **Swappable rubrics** — drop a new `.json` file into `/rubrics/` and it appears in the dropdown on next server start; no code changes needed

## Included rubrics

| Rubric | File | Categories |
|--------|------|------------|
| **Parcel Land Use Classification** | `parcel-landuse.json` | Residential, Commercial, Industrial, Vacant/Undeveloped, Mixed-Use, Infrastructure/Institutional |
| **Neighborhood Character** | `neighborhood-character.json` | Suburban Residential, Urban Core/Dense Urban, Rural/Agricultural, Industrial/Logistics Corridor, Transitional/Mixed-Development Zone |
| **Property Condition (Aerial Assessment)** | `property-condition-aerial.json` | Well-Maintained, Minor Deferred Maintenance, Significant Deferred Maintenance, Under Construction, Recently Developed |

Each rubric includes per-category visual signals and edge cases that guide Claude's reasoning.

## Included sample images

All six samples are sourced from publicly available aerial imagery and cover a range of land use scenarios:

| File | What it demonstrates |
|------|----------------------|
| `suburban-residential-single-family.png` | Classic postwar subdivision grid — single-family lots, driveways, consistent setbacks |
| `commercial-bigbox-retail-building.png` | Big-box retail footprint with large surface parking lot and loading dock access |
| `industrial-truck-trailer-storage-yard.png` | Industrial storage yard — truck courts, fenced perimeter, minimal landscaping |
| `institutional-campus-solar-covered-parking.png` | Institutional campus with solar-canopied parking structures |
| `rural-residential-wooded-parcel.png` | Rural wooded parcel — sparse road network, natural vegetation, low impervious cover |
| `vacant-undeveloped-lot.png` | Vacant infill lot — no structures, bare soil, adjacent to developed parcels |

## Quick start

**Prerequisites**

- Node.js 20 or later — [nodejs.org](https://nodejs.org)
- An Anthropic API key — [console.anthropic.com](https://console.anthropic.com) (you must supply your own; no key is included in this repo)

**Clone and install**

```bash
git clone https://github.com/Brandon91-sudo/rubric-vision.git
cd rubric-vision

cd server && npm install
cd ../client && npm install
```

**Add your API key**

```bash
cp .env.example server/.env
# Open server/.env and set your key:
# ANTHROPIC_API_KEY=sk-ant-...
```

**Start both servers**

Terminal 1 — backend:
```bash
cd server
npm run dev
# Listening on http://localhost:3001
```

Terminal 2 — frontend:
```bash
cd client
npm run dev
# Open http://localhost:5173
```

## How to use

Open `http://localhost:5173`. Click any sample in the **Try a sample** grid — the image loads into the drop zone and the rubric picker switches to the suggested rubric automatically. Or drag your own aerial image in. Click **Classify** and watch Claude's reasoning stream in. Once the result appears, use **Ask a follow-up** to probe specific details, click **Grade this result** to have Claude score its own classification, or hit **Export XLSX** in the history panel to download the full session as a spreadsheet with embedded thumbnails.

## Architecture

**Stack:** Node.js + Express (port 3001) for the backend, Vite + React + Tailwind CSS (port 5173) for the frontend. The Vite dev server proxies `/api/*` to the backend so the API key never touches the browser.

**Request flow:**

```
Browser (React)
  │
  ├─ POST /api/classify ──► load rubric JSON ──► resize image (sharp)
  │                          build prompt         ──► Claude Vision (SSE stream)
  │                                               ◄── tokens streamed back
  │
  ├─ POST /api/followup ──► re-attach image ──► Claude (SSE stream)
  │
  ├─ POST /api/grade ────► separate Claude call ──► JSON score response
  │
  ├─ GET  /api/rubrics ──► read /rubrics/*.json ──► return list
  ├─ GET  /api/samples ──► read /sample-images/ ──► return list
  └─ POST /api/export  ──► ExcelJS workbook ──► .xlsx download
```

The ANTHROPIC_API_KEY lives only in `server/.env` and is never sent to the client.

## Adding your own rubric

Create a new `.json` file in `/rubrics/` following this schema:

```json
{
  "name": "Your Rubric Name",
  "description": "One sentence describing what this rubric classifies.",
  "categories": [
    {
      "id": "category-id",
      "label": "Display Label",
      "signals": ["visual signal 1", "visual signal 2", "visual signal 3"],
      "edge_cases": ["ambiguous case → how to classify it"]
    }
  ],
  "output_schema": {
    "category": "string",
    "confidence": "number 0-1",
    "reasoning": "string",
    "flags": "array of strings"
  }
}
```

Restart the server. The new rubric appears in the dropdown immediately.

## Coursework concepts demonstrated

- **Vision API** — base64 image sent with each classification, follow-up, and grade request
- **Streaming (SSE)** — `anthropic.messages.stream()` piped through Express as Server-Sent Events, consumed via `ReadableStream` in the browser
- **Conversation history** — prior turns accumulated and re-sent on each follow-up so Claude maintains context
- **Temperature control** — user-adjustable `temperature` parameter passed to each classification call
- **Structured output via prompt engineering** — rubric schema embedded in the prompt; `parseResultJson()` extracts the trailing JSON block from Claude's response
- **Self-grading** — a second independent Claude call evaluates the original classification and returns a scored critique; demonstrates Claude-as-evaluator pattern
- **Server-side key management** — API key read from `server/.env`, never returned to the client; Vite proxy ensures all API traffic routes through the backend

## Notes

- Sample imagery was sourced from **ArcGIS Online Map Viewer** (public, no login required). Any aerial or satellite screenshot works — Google Maps Satellite view, Google Earth, USGS National Map, etc.
- The app includes a coordinate input that opens ArcGIS Map Viewer at a specified lat/lon; screenshot the location and drag it into the upload area.
- This is a portfolio demonstration. No authentication, database, rate limiting, or production deployment configuration is included.

## License

MIT — see [LICENSE](./LICENSE).
