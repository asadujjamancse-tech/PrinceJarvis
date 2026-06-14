"""
Prince Jarvis Voice Server
Whisper STT (faster-whisper) + Piper TTS
Port: 8765
"""
from __future__ import annotations

import asyncio
import logging
import os
import tempfile
from collections.abc import AsyncGenerator

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from faster_whisper import WhisperModel

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(name)s: %(message)s")
logger = logging.getLogger("voice-server")

WHISPER_MODEL_SIZE: str = os.getenv("WHISPER_MODEL", "base.en")
PIPER_BINARY: str = os.getenv("PIPER_BINARY", "piper")
PIPER_MODEL: str = os.getenv("PIPER_MODEL", "")
PIPER_CONFIG: str = os.getenv("PIPER_CONFIG", "")
PIPER_SAMPLE_RATE: str = os.getenv("PIPER_SAMPLE_RATE", "22050")

app = FastAPI(title="Jarvis Voice Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

_whisper: WhisperModel | None = None


def _get_whisper() -> WhisperModel:
    global _whisper
    if _whisper is None:
        logger.info("Loading Whisper model '%s' …", WHISPER_MODEL_SIZE)
        _whisper = WhisperModel(WHISPER_MODEL_SIZE, device="cpu", compute_type="int8")
        logger.info("Whisper ready.")
    return _whisper


# ── STT ───────────────────────────────────────────────────────────────────────

async def _transcribe_stream(audio_bytes: bytes) -> AsyncGenerator[str, None]:
    """Run faster-whisper and yield each segment as an SSE event."""
    model = _get_whisper()

    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as f:
        f.write(audio_bytes)
        tmp_path = f.name

    try:
        loop = asyncio.get_running_loop()
        # Run blocking Whisper call in a thread pool
        segments, _ = await loop.run_in_executor(
            None,
            lambda: model.transcribe(
                tmp_path,
                beam_size=5,
                language="en",
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 400},
            ),
        )
        for seg in segments:
            text = seg.text.strip()
            if text:
                yield f"data: {text}\n\n"
        yield "data: [DONE]\n\n"
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)) -> StreamingResponse:
    """Accept audio file, stream transcription segments as SSE."""
    data = await audio.read()
    if not data:
        raise HTTPException(400, "Empty audio payload")
    return StreamingResponse(
        _transcribe_stream(data),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── TTS ───────────────────────────────────────────────────────────────────────

async def _piper_stream(text: str) -> AsyncGenerator[bytes, None]:
    """Pipe text through piper binary and stream raw 16-bit PCM chunks."""
    if not PIPER_MODEL:
        raise HTTPException(503, "PIPER_MODEL is not configured")

    cmd = [PIPER_BINARY, "--model", PIPER_MODEL, "--output_raw"]
    if PIPER_CONFIG:
        cmd += ["--config", PIPER_CONFIG]

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    assert proc.stdin and proc.stdout

    proc.stdin.write(text.encode())
    proc.stdin.close()

    chunk_size = 4096
    while True:
        chunk = await proc.stdout.read(chunk_size)
        if not chunk:
            break
        yield chunk

    await proc.wait()


@app.post("/speak")
async def speak(text: str = Form(...)) -> StreamingResponse:
    """Accept text, stream raw 16-bit PCM audio from Piper."""
    if not text.strip():
        raise HTTPException(400, "Empty text")
    return StreamingResponse(
        _piper_stream(text),
        media_type="audio/raw",
        headers={
            "X-Sample-Rate": PIPER_SAMPLE_RATE,
            "X-Channels": "1",
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ── Health ────────────────────────────────────────────────────────────────────

@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "whisper_model": WHISPER_MODEL_SIZE,
        "piper_configured": bool(PIPER_MODEL),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8765, log_level="info")
