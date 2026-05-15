# Docker

Compose stack: backend (FastAPI) + frontend (Nginx static) + optional Kokoro TTS.

## Run

```bash
# From repo root
cp .env.example backend/.env
# Fill in API keys in backend/.env

cd docker
docker compose up --build
```

| Service | Port | URL |
|---|---|---|
| Frontend (Nginx) | 3000 | http://localhost:3000 |
| Backend (FastAPI) | 8000 | http://localhost:8000 |
| Kokoro TTS (optional) | 8880 | http://localhost:8880 |

## Files

| File | Role |
|---|---|
| `docker-compose.yml` | Service definitions, volume mounts, env passthrough |
| `Dockerfile.backend` | Python 3.12 slim image, installs `requirements.txt`, runs `uvicorn` |
| `Dockerfile.frontend` | Node 22 build stage, Nginx serve stage |
| `nginx.conf` | Static file serving + `/api` proxy to backend on port 8000 |

## Kokoro TTS (optional fallback)

Kokoro runs as a separate container only when `CARTESIA_API_KEY` is absent. Pull the image:

```bash
docker pull ghcr.io/remsky/kokoro-fastapi-cpu:v0.2.2
```

Already referenced in `docker-compose.yml`. CPU-only: expect 3-5s per sentence.
