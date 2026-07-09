# Sayso — Voice Copilot for Elevator Maintenance

## Stack
- **API**: FastAPI + LangGraph (voice pipeline) + LangChain (vendor-agnostic LLM) + PostgreSQL + S3
- **Mobile**: React PWA (technician app) — port 5173
- **Dashboard**: React (manager app) — port 5174

## Quick Start

### 1. Backend

```bash
cd api
cp .env.example .env        # fill in your keys
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Technician PWA

```bash
cd mobile
npm install
npm run dev                 # http://localhost:5173
```

### 3. Manager Dashboard

```bash
cd dashboard
npm install
npm run dev                 # http://localhost:5174
```

## Environment Variables (api/.env)

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `LLM_PROVIDER` | `anthropic` / `openai` / `google` |
| `LLM_MODEL` | e.g. `claude-sonnet-4-6`, `gpt-4o` |
| `STT_PROVIDER` | `openai` (Whisper) |
| `AWS_ACCESS_KEY_ID` | S3 credentials |
| `AWS_SECRET_ACCESS_KEY` | S3 credentials |
| `S3_BUCKET_NAME` | Bucket for audio + photos |
| `JWT_SECRET_KEY` | Change in production |

## LangGraph Pipeline

```
Audio Upload → S3
     ↓
[transcribe]  — Whisper API (Hindi + English auto-detect)
     ↓
[detect_language]  — LLM classifies en/hi/hinglish
     ↓
[extract]  — LLM extracts structured JSON per elevator prompt
     ↓  (retry up to 2x on JSON parse failure)
[validate]  — normalise deficiencies list, ensure required keys
     ↓
Save to DB → Delete audio → WebSocket broadcast to dashboard
```

## Switching LLM Provider

Change `LLM_PROVIDER` in `.env` — no code change needed:
- `anthropic` → Claude claude-sonnet-4-6 (default)
- `openai`    → GPT-4o
- `google`    → Gemini 1.5 Pro
