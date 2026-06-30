# Kurv Statement Analyzer & Optimization Engine

Merchant statement audit, processing cost analysis, and proposal generation for Kurv-style merchant services workflows. Turn processing statements into concrete savings conversations with two-track proposals: Interchange-Plus optimization and Zero-Fee / surcharge model estimates.

## What This Tool Does

- **Manual Entry** — Enter statement values directly. No API keys, no AI, full proposal math and export.
- **Local PDF Extraction** — Server-side text extraction from PDFs with heuristic field detection. Low-confidence fields are marked estimated.
- **AI Assist (optional)** — Provider-agnostic architecture with Gemini support. OpenAI and Anthropic stubs included for future implementation.
- **Dual-track proposals** — Track A (Interchange-Plus) and Track B (Zero-Fee / surcharge model estimate).
- **Export** — Review-locked HTML proposal with assumptions, field status, and compliance disclaimers.
- **Streamlit companion** — Downloadable local Python app for offline manual audits.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app runs fully without any AI keys. Manual mode is the default.

## Parser Configuration

Set in `.env.local`:

```env
PARSER_PROVIDER=manual   # manual | local | gemini | openai | anthropic

# Optional — server-side only, never exposed to the browser
GEMINI_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
```

| Mode | API Key | Description |
|------|---------|-------------|
| `manual` | None | User enters all values. Default and recommended for sensitive statements. |
| `local` | None | PDF text extraction via `pdf-parse` + heuristic field detection. |
| `gemini` | `GEMINI_API_KEY` | AI-assisted extraction via Google Gemini. |
| `openai` | `OPENAI_API_KEY` | Stub — not yet implemented. |
| `anthropic` | `ANTHROPIC_API_KEY` | Stub — not yet implemented. |

Check available providers at runtime: `GET /api/analyze`

## Using Manual Mode

1. Select **Manual Entry** as the parser mode.
2. Enter merchant name, statement period, gross volume, total fees, and transaction count.
3. Optionally enter interchange, markup, and card-brand splits (leave at 0 to estimate).
4. Click **Apply Values & Build Proposal**.
5. Review field status badges, confirm **Review & Lock Values**, then export.

## Using Gemini Mode

1. Add `GEMINI_API_KEY` to `.env.local`.
2. Select **AI Assist** and choose **Google Gemini**.
3. Read the privacy notice and check the confirmation box.
4. Upload a PDF statement.
5. Review all extracted values — AI output is not trusted until you confirm.

## Exporting Proposals

1. Complete an audit (manual, local, or AI).
2. Review estimated vs verified fields.
3. Check **I have reviewed the audit numbers**.
4. Click **Export Proposal** for a printable HTML report.

Reports include: field status, assumptions, compliance disclaimer, and "estimated savings" unless all inputs are verified.

## Streamlit Companion

Click **Download Local Streamlit Companion App** to get `kurv_statement_analyzer.py`.

```bash
pip install streamlit pdfplumber pandas google-genai
streamlit run kurv_statement_analyzer.py
```

- Manual mode works fully offline.
- AI parsing requires a provider API key and internet access.
- AI mode is not fully offline.

## Compliance Disclaimer

Surcharging availability depends on card brand rules, state law, merchant category, processor configuration, checkout disclosure, and receipt disclosure. Debit and prepaid cards must not be surcharged. This tool provides estimates and is not legal or compliance advice.

## Privacy Disclaimer

Automated AI parsing sends statement data to the selected AI provider. Use Manual Entry or Local Extraction for sensitive or restricted statements. Provider API keys are server-side only and never sent to the browser.

## Development

```bash
npm run dev      # Start dev server
npm run build    # Production build
npm run lint     # ESLint
npm run test     # Unit tests (normalization, proposal math, export escaping)
```

## Project Structure

```
lib/
  parsing/          # Provider abstraction, normalization, local PDF parser
  proposal/         # Track A/B math engine
  export/           # HTML report builder with escaping
  demoData.ts       # Demo data (Load Demo Data button only)
app/
  api/analyze/      # Parse endpoint + provider discovery
  page.tsx          # Main dashboard UI
```
