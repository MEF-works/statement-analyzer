# Merchant Statement Analyzer

**A review-first processing-statement analysis engine that turns messy merchant data into normalized audit records, cost models, and explainable proposal outputs.**

The project was built for merchant-services workflows where raw statements may arrive as PDFs, extracted values may be uncertain, and proposal math should not silently outrun the evidence.

Its core design principle is simple: **parsed data is not trusted data until a human reviews it.**

## What it demonstrates

- **Multiple ingestion paths** — manual entry, local PDF extraction, and optional AI-assisted parsing.
- **Provider abstraction** — parsing is selected behind a common interface instead of wiring the product to one model vendor.
- **Confidence-aware normalization** — extracted fields can remain estimated until explicitly reviewed.
- **Deterministic proposal math** — pricing/proposal logic is kept separate from document extraction.
- **Review locks** — proposal export requires an explicit human review step.
- **Privacy-aware defaults** — manual and local modes work without sending statement data to an external model provider.
- **Output escaping and tests** — normalization, proposal behavior, and generated HTML are treated as code paths worth validating.

## Processing flow

```text
merchant statement
      │
      ├── manual entry
      ├── local PDF extraction
      └── optional AI extraction
                │
                ▼
         normalize fields
                │
      ├── verified values
      ├── estimated values
      └── missing values
                │
                ▼
          human review
                │
                ▼
       proposal math engine
                │
                ▼
      review-locked HTML output
```

## Analysis modes

| Mode | External API | Purpose |
| --- | --- | --- |
| `manual` | No | enter values directly; default path |
| `local` | No | extract text locally and apply heuristic field detection |
| `gemini` | Yes | optional AI-assisted extraction using Google Gemini |
| `openai` | Planned | provider stub only |
| `anthropic` | Planned | provider stub only |

The app runs fully in manual mode with no AI credentials.

## Proposal model

The current workflow produces two comparison tracks:

- **Interchange-Plus optimization** — models an alternative processing-cost structure.
- **Surcharge / zero-fee estimate** — models a separate pricing scenario where applicable.

The application keeps extraction and proposal math separate so an uncertain parser result does not become authoritative merely because downstream calculations are deterministic.

## Quick start

```bash
git clone https://github.com/MEF-works/statement-analyzer.git
cd statement-analyzer
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Parser configuration

```env
PARSER_PROVIDER=manual

GEMINI_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
```

Use `GET /api/analyze` to inspect the providers available in the running application.

## Typical workflow

1. Choose manual, local, or AI-assisted ingestion.
2. Enter or extract statement values.
3. Review which fields are verified, estimated, or missing.
4. Build the proposal model.
5. Confirm that the numbers have been reviewed.
6. Export a printable HTML report with assumptions and disclaimers.

## Architecture

```text
Next.js application
      │
      ├── UI / review workflow
      └── /api/analyze
              │
              ▼
        parsing providers
              │
      ├── manual
      ├── local PDF
      └── Gemini
              │
              ▼
       normalization layer
              │
              ▼
       proposal math layer
              │
              ▼
        HTML export layer
```

### Repository structure

```text
lib/
  parsing/          # provider abstraction, extraction and normalization
  proposal/         # proposal / pricing calculations
  export/           # escaped HTML report generation
  demoData.ts       # explicit demo-only values
app/
  api/analyze/      # parsing endpoint + provider discovery
  page.tsx          # main review and proposal workflow
```

## Tests

```bash
npm test
```

The current test command exercises parsing/normalization behavior. Additional proposal and export validation paths are documented in the codebase and remain good candidates for expanding CI coverage.

## Streamlit companion

The interface can also produce a local Python companion for manual/offline analysis.

```bash
pip install streamlit pdfplumber pandas google-genai
streamlit run kurv_statement_analyzer.py
```

Manual mode remains local; AI-assisted parsing requires the selected provider and internet access.

## Privacy boundary

AI parsing sends statement content to the configured provider. For sensitive or restricted data, use **Manual Entry** or **Local Extraction**.

Provider API keys are intended to remain server-side and are not part of the browser-facing configuration contract.

## Compliance note

Surcharging availability depends on card-brand rules, state law, merchant category, processor configuration, checkout disclosure, and receipt disclosure. Debit and prepaid cards must not be surcharged. Outputs from this project are estimates and are not legal or compliance advice.

## Stack

- Next.js 15
- React 19
- TypeScript
- `pdf-parse`
- Google Gemini API, optional
- Tailwind CSS

Built by [MEF-works](https://github.com/MEF-works).
