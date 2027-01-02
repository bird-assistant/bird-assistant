# syntax=docker/dockerfile:1.7
# Multi-target container image for Bird Assistant (羽迹) backend services.
# Targets:
#   - business   : bird-business API hub (:8200) with offline district lookup + FFmpeg
#   - photo      : bird-photo recognition fallback gateway (:8210)
#   - audio      : bird-audio BirdNET v2.4 LiteRT service (:8220)
#   - vision-cpu : bird-vision service (:18000) for CPU / mock verification
#   - vision-gpu : bird-vision service (:18000) with PyTorch + Ultralytics + OpenCLIP

ARG PYTHON_VERSION=3.12-slim

FROM python:${PYTHON_VERSION} AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    PYTHONPATH=/app/backend/src

RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        ffmpeg \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system bird && useradd --system --gid bird --home-dir /app --shell /usr/sbin/nologin bird

WORKDIR /app/backend

COPY backend/pyproject.toml ./
COPY backend/src ./src
COPY backend/config ./config

RUN pip install --no-cache-dir --upgrade pip setuptools \
    && pip install --no-cache-dir --no-build-isolation -e .

RUN mkdir -p \
        /var/lib/bird-business \
        /var/lib/bird-photo \
        /var/lib/bird-audio/tmp \
        /var/cache/bird-vision/species-text-cache \
    && chown -R bird:bird /app /var/lib/bird-business /var/lib/bird-photo /var/lib/bird-audio /var/cache/bird-vision

# ---- Target 1: Public Business API Service (:8200) ----
FROM base AS business
RUN pip install --no-cache-dir ".[districts]"
USER bird
EXPOSE 8200
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8200/readyz || exit 1
CMD ["bird-business", "--host", "127.0.0.1", "--port", "8200", "--workers", "1"]

# ---- Target 2: Photo Fallback Gateway (:8210) ----
FROM base AS photo
USER bird
EXPOSE 8210
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8210/healthz || exit 1
CMD ["python", "-m", "uvicorn", "bird_business.photo_gateway:create_app", "--factory", "--host", "127.0.0.1", "--port", "8210", "--no-access-log"]

# ---- Target 3: BirdNET Audio Service (:8220) ----
FROM base AS audio
RUN pip install --no-cache-dir ".[audio]"
USER bird
EXPOSE 8220
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8220/readyz || exit 1
CMD ["python", "-m", "uvicorn", "bird_audio.app:create_app", "--factory", "--host", "127.0.0.1", "--port", "8220", "--no-access-log"]

# ---- Target 4: Vision Service (CPU / Demo mode on :18000) ----
FROM base AS vision-cpu
ENV BIRD_VISION_DEVICE=cpu \
    BIRD_VISION_ALLOW_PRODUCTION_CPU=true
USER bird
EXPOSE 18000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:18000/readyz || exit 1
CMD ["bird-vision", "--host", "127.0.0.1", "--port", "18000", "--workers", "1"]

# ---- Target 5: Vision Service (GPU CUDA runtime on :18000) ----
FROM base AS vision-gpu
RUN pip install --no-cache-dir ".[gpu]"
ENV BIRD_VISION_DEVICE=cuda \
    BIRD_VISION_DETECTOR_BACKEND=yolo \
    BIRD_VISION_SPECIES_BACKEND=bioclip \
    BIRD_VISION_DETECTION_HIGH_RESOLUTION_ENABLED=true \
    HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1
USER bird
EXPOSE 18000
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
    CMD curl -fsS http://127.0.0.1:18000/readyz || exit 1
CMD ["bird-vision", "--host", "127.0.0.1", "--port", "18000", "--workers", "1"]
