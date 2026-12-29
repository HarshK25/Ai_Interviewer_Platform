# Lean backend-only production image for FastAPI + Whisper + ChromaDB
# (No PyTorch/CUDA/frontend build — tailored for small CPU VMs like InstaBox)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libpq5 \
    postgresql-client \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.prod.txt .
RUN pip install --no-cache-dir -r requirements.prod.txt

# Pre-download Whisper base model (~140 MB) for offline STT
RUN python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"

# Copy backend source only (frontend is deployed separately on Cloudflare Pages)
COPY app/ ./app/
COPY scripts/ ./scripts/

# Ensure data directory exists for ChromaDB persistence
RUN mkdir -p /app/data/chroma_db

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

CMD ["sh", "-c", "python scripts/create_tables.py && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1"]
