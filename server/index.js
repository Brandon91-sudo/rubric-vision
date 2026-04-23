import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Anthropic from '@anthropic-ai/sdk';
import ExcelJS from 'exceljs';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUBRICS_DIR  = path.join(__dirname, '..', 'rubrics');
const SAMPLES_DIR  = path.join(__dirname, '..', 'sample-images');

// Display names and suggested rubrics for each sample image
const SAMPLE_META = {
  'commercial-bigbox-retail-building':          { name: 'Big-Box Retail',          suggestedRubric: 'parcel-landuse'           },
  'industrial-truck-trailer-storage-yard':      { name: 'Industrial Storage Yard',  suggestedRubric: 'neighborhood-character'   },
  'institutional-campus-solar-covered-parking': { name: 'Institutional Campus',     suggestedRubric: 'parcel-landuse'           },
  'rural-residential-wooded-parcel':            { name: 'Rural Wooded Parcel',      suggestedRubric: 'parcel-landuse'           },
  'suburban-residential-single-family':         { name: 'Suburban Residential',     suggestedRubric: 'neighborhood-character'   },
  'vacant-undeveloped-lot':                     { name: 'Vacant Lot',               suggestedRubric: 'parcel-landuse'           },
};

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function resizeImageBase64(base64, mimeType = 'image/jpeg') {
  const buffer = Buffer.from(base64, 'base64');
  const resized = await sharp(buffer)
    .resize(1568, 1568, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return resized.toString('base64');
}

async function loadRubric(rubricId) {
  const filePath = path.join(RUBRICS_DIR, `${rubricId}.json`);
  const content = JSON.parse(await fs.readFile(filePath, 'utf8'));
  if (!content.name || !content.categories) throw new Error(`Invalid rubric: ${rubricId}`);
  return content;
}

function buildClassifyPrompt(rubric) {
  const categoryList = rubric.categories
    .map(cat => {
      const signals = cat.signals.map(s => `    • ${s}`).join('\n');
      const edgeCases = cat.edge_cases
        ? '\n  Edge cases:\n' + cat.edge_cases.map(e => `    – ${e}`).join('\n')
        : '';
      return `  **${cat.label}** (id: "${cat.id}")\n  Signals:\n${signals}${edgeCases}`;
    })
    .join('\n\n');

  return `Classify this aerial image using the "${rubric.name}" rubric.

${rubric.description}

Categories:
${categoryList}

Instructions:
1. Examine the image carefully, noting specific visual features visible from above.
2. Work through each category's signals, explicitly noting which are present or absent.
3. Choose the single best-matching category.
4. After your reasoning, output ONLY a JSON block — no markdown fences — that matches this schema exactly:
${JSON.stringify(rubric.output_schema, null, 2)}`;
}

// GET /api/rubrics
app.get('/api/rubrics', async (req, res) => {
  try {
    const files = await fs.readdir(RUBRICS_DIR);
    const rubrics = (
      await Promise.all(
        files
          .filter(f => f.endsWith('.json'))
          .map(async f => {
            try {
              const content = JSON.parse(await fs.readFile(path.join(RUBRICS_DIR, f), 'utf8'));
              if (!content.name || !content.categories) return null;
              return {
                id: f.replace('.json', ''),
                name: content.name,
                description: content.description,
              };
            } catch {
              return null;
            }
          })
      )
    ).filter(Boolean);
    res.json(rubrics);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/samples  — list available sample images with metadata
app.get('/api/samples', async (req, res) => {
  try {
    const files = await fs.readdir(SAMPLES_DIR);
    const samples = files
      .filter(f => /\.(png|jpe?g)$/i.test(f))
      .map(f => {
        const id = f.replace(/\.(png|jpe?g)$/i, '');
        const meta = SAMPLE_META[id] ?? { name: id, suggestedRubric: 'parcel-landuse' };
        return { id, filename: f, ...meta };
      });
    res.json(samples);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/samples/:id  — serve a sample image as base64 JSON
app.get('/api/samples/:id', async (req, res) => {
  try {
    const id = req.params.id;
    // Reject any path traversal attempts
    if (/[/\\.]/.test(id)) return res.status(400).json({ error: 'Invalid id' });

    const files = await fs.readdir(SAMPLES_DIR);
    const filename = files.find(f => f.replace(/\.(png|jpe?g)$/i, '') === id);
    if (!filename) return res.status(404).json({ error: 'Sample not found' });

    const buffer = await fs.readFile(path.join(SAMPLES_DIR, filename));
    const ext = path.extname(filename).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';

    res.json({ base64: buffer.toString('base64'), mimeType, filename });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/classify  — streams SSE tokens
app.post('/api/classify', async (req, res) => {
  const { imageBase64, rubricId, temperature = 0.2, conversationHistory = [] } = req.body;

  if (!imageBase64 || !rubricId) {
    return res.status(400).json({ error: 'imageBase64 and rubricId are required' });
  }

  try {
    const rubric = await loadRubric(rubricId);
    const resizedImage = await resizeImageBase64(imageBase64);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const messages = [
      ...conversationHistory,
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: resizedImage } },
          { type: 'text', text: buildClassifyPrompt(rubric) },
        ],
      },
    ];

    const stream = anthropic.messages.stream({
      model: 'claude-sonnet-4-5',
      max_tokens: 2048,
      temperature,
      system:
        'You are a careful visual analyst applying a provided rubric to classify aerial imagery. You reason systematically through visual evidence before reaching a conclusion. Always output valid JSON at the end of your response matching the provided output schema exactly.',
      messages,
    });

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        const payload = JSON.stringify({ text: chunk.delta.text });
        console.log('[SSE send]', payload);
        res.write(`data: ${payload}\n\n`);
      }
    }

    console.log('[SSE send] [DONE]');
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('[/api/classify] error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    } else {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    }
  }
});

// POST /api/followup  — streams SSE tokens, re-attaches image
app.post('/api/followup', async (req, res) => {
  const { conversationHistory = [], userMessage, imageBase64 } = req.body;

  if (!userMessage || !imageBase64) {
    return res.status(400).json({ error: 'userMessage and imageBase64 are required' });
  }

  try {
    const resizedImage = await resizeImageBase64(imageBase64);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const messages = [
      ...conversationHistory,
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: resizedImage } },
          { type: 'text', text: userMessage },
        ],
      },
    ];

    const stream = anthropic.messages.stream({
      model: 'claude-sonnet-4-5',
      max_tokens: 1024,
      system:
        'You are a careful visual analyst. The user is asking follow-up questions about an aerial image you previously classified. Reference specific visual details from the image directly in your response.',
      messages,
    });

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        const payload = JSON.stringify({ text: chunk.delta.text });
        console.log('[SSE send followup]', payload);
        res.write(`data: ${payload}\n\n`);
      }
    }

    console.log('[SSE send followup] [DONE]');
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('[/api/followup] error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    } else {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    }
  }
});

// POST /api/grade  — Claude evaluates its own classification
app.post('/api/grade', async (req, res) => {
  const { classification, rubricId, imageBase64 } = req.body;

  if (!classification || !rubricId || !imageBase64) {
    return res.status(400).json({ error: 'classification, rubricId, and imageBase64 are required' });
  }

  try {
    const rubric = await loadRubric(rubricId);
    const resizedImage = await resizeImageBase64(imageBase64);

    const gradePrompt = `You previously classified this aerial image. Here is the classification result:

${JSON.stringify(classification, null, 2)}

The rubric used was: "${rubric.name}"
${rubric.description}

Evaluate the quality of this classification on a scale of 1–10. Consider:
- Whether the chosen category is the best fit given what is visible in the aerial image
- Whether the reasoning is specific and grounded in visual signals from the rubric
- Whether important signals were missed or misidentified
- Whether the confidence score is well-calibrated

Respond with JSON only — no markdown fences:
{
  "score": <number 1-10>,
  "assessment": "<one sentence overall verdict>",
  "strengths": ["<what the classification got right>"],
  "weaknesses": ["<what it missed or could improve>"],
  "suggested_category": "<the category you would choose, or same if you agree>"
}`;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: resizedImage } },
            { type: 'text', text: gradePrompt },
          ],
        },
      ],
    });

    const raw = response.content[0].text.trim();
    // Strip markdown fences if model adds them despite instructions
    const jsonText = raw.replace(/^```json?\s*/i, '').replace(/\s*```$/, '');
    res.json(JSON.parse(jsonText));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/export  — builds an XLSX workbook with embedded image thumbnails
app.post('/api/export', async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items array is required' });
  }

  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Rubric Vision';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Classifications', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = [
      { header: 'Image',      key: 'image',      width: 22  },
      { header: 'Timestamp',  key: 'timestamp',  width: 13  },
      { header: 'Rubric',     key: 'rubric',     width: 30  },
      { header: 'Category',   key: 'category',   width: 26  },
      { header: 'Confidence', key: 'confidence', width: 12  },
      { header: 'Reasoning',  key: 'reasoning',  width: 62  },
      { header: 'Flags',      key: 'flags',      width: 42  },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.height = 20;
    headerRow.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.alignment = { vertical: 'middle' };
    });

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const rowNum = i + 2;

      const row = sheet.addRow({
        image:      '',
        timestamp:  item.timestamp ?? '',
        rubric:     item.rubricName ?? '',
        category:   item.result?.category ?? '',
        confidence: item.result?.confidence != null
          ? `${Math.round(item.result.confidence * 100)}%` : '',
        reasoning:  item.result?.reasoning ?? '',
        flags:      Array.isArray(item.result?.flags) ? item.result.flags.join('; ') : '',
      });

      // 100px thumbnail + padding; 80pt ≈ 107px at 96 DPI
      row.height = 80;
      row.getCell('reasoning').alignment = { wrapText: true, vertical: 'top' };
      row.getCell('flags').alignment     = { wrapText: true, vertical: 'top' };
      row.getCell('timestamp').alignment = { vertical: 'top' };
      row.getCell('rubric').alignment    = { vertical: 'top' };
      row.getCell('category').alignment  = { vertical: 'top' };
      row.getCell('confidence').alignment = { horizontal: 'center', vertical: 'top' };
      row.getCell('image').alignment     = { horizontal: 'center', vertical: 'middle' };

      // Zebra stripe
      if (i % 2 === 1) {
        row.eachCell(cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        });
      }

      if (item.thumbnailBase64) {
        try {
          const imageId = workbook.addImage({
            base64: item.thumbnailBase64,
            extension: 'jpeg',
          });
          sheet.addImage(imageId, {
            tl: { col: 0, row: rowNum - 1 },
            ext: { width: 100, height: 100 },
            editAs: 'oneCell',
          });
        } catch (imgErr) {
          console.warn(`[/api/export] skipping image for row ${rowNum}:`, imgErr.message);
        }
      }
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rubric-vision-${new Date().toISOString().slice(0, 10)}.xlsx"`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[/api/export] error:', err.message);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Rubric Vision server running on http://localhost:${PORT}`));
