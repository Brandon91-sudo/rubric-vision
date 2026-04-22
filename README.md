# Rubric Vision

A Claude-powered visual analyst that applies swappable rubrics to aerial imagery.

## Setup

### 1. Add your API key

```bash
cp .env.example server/.env
# Edit server/.env and set ANTHROPIC_API_KEY=your_key_here
```

### 2. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Start both servers

Terminal 1 (server):
```bash
cd server && npm run dev
```

Terminal 2 (client):
```bash
cd client && npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

---

## Getting aerial imagery

Any aerial or satellite screenshot works. Recommended sources:

- **ArcGIS Map Viewer** — use the "Open in Map Viewer" helper built into the app (enter lat/lon, navigate to the location, screenshot)
- **Google Maps** — switch to Satellite view, zoom to level 18-20, screenshot
- **Google Earth** — export a view or screenshot
- **USGS National Map** — [https://apps.nationalmap.gov/viewer/](https://apps.nationalmap.gov/viewer/)

Drag your screenshot directly onto the upload area.

---

## Architecture

```
rubric-vision/
├── server/          Express API (port 3001)
│   └── index.js     /api/classify, /api/followup, /api/grade, /api/rubrics
├── client/          Vite + React + Tailwind (port 5173)
│   └── src/
│       ├── App.jsx
│       └── components/
│           ├── ImageInput.jsx    drag-drop upload + ArcGIS helper
│           ├── RubricPicker.jsx  rubric dropdown + temperature slider
│           ├── ResultPanel.jsx   streaming results + follow-up + grading
│           └── HistoryPanel.jsx  session history
└── rubrics/         JSON rubric definitions (swap or add your own)
```

## Rubrics

| File | Description |
|------|-------------|
| `parcel-landuse.json` | Land use classification (residential, commercial, industrial…) |
| `neighborhood-character.json` | Neighborhood type (suburban, urban-core, rural…) |
| `property-condition-aerial.json` | Visible condition from aerial (well-maintained, deferred maintenance…) |

Add a new rubric by dropping a `.json` file in `/rubrics/` — the app picks it up automatically.

## Coursework concepts demonstrated

| Feature | Concept |
|---------|---------|
| `/api/classify` proxies to Claude | Server-side API key security |
| SSE token streaming | Streaming responses |
| Temperature slider | Temperature control |
| "Ask a follow-up" | Conversation history |
| "Grade this result" | Prompt evaluation / Claude grades its own output |
| Swappable rubric JSON files | Prompt engineering |
