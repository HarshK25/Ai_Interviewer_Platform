# ── Stage 1: Build React frontend ─────────────────────────────────────────────
FROM node:22-alpine AS frontend-builder

WORKDIR /build
COPY frontend-app/package*.json ./
RUN npm ci
COPY frontend-app/ ./
RUN npm run build

# ── Stage 2: FastAPI backend runtime ──────────────────────────────────────────
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libpq-dev \
    postgresql-client \
    gcc \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Pre-download Whisper base model & embedding model into image layers
RUN python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"

# Copy backend source & built frontend bundle
COPY app/ ./app/
COPY scripts/ ./scripts/
COPY --from=frontend-builder /build/dist ./frontend/

# Ensure data directory exists for ChromaDB persistence
RUN mkdir -p /app/data/chroma_db

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

CMD ["sh", "-c", "python scripts/create_tables.py && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2"]
