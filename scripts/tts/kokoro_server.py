r"""Local Kokoro text-to-speech server with an OpenAI-compatible API (CPU, offline).

Endpoints (same shape as Kokoro-FastAPI, so either can back the app):
  GET  /health              -> {"status": "healthy"}
  GET  /v1/audio/voices     -> {"voices": [...]}
  POST /v1/audio/speech     {input, voice, speed?, response_format?: "wav"} -> audio/wav

Run:  .venv-tts\Scripts\python scripts\tts\kokoro_server.py   (listens on 127.0.0.1:8880)
"""
import io
import os
import time
from pathlib import Path

import soundfile as sf
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from kokoro_onnx import Kokoro
from pydantic import BaseModel, Field

HERE = Path(__file__).resolve().parent
MODELS = HERE / "models"
MODEL_FILE = os.environ.get("KOKORO_MODEL", str(MODELS / "kokoro-v1.0.int8.onnx"))
VOICES_FILE = os.environ.get("KOKORO_VOICES", str(MODELS / "voices-v1.0.bin"))
PORT = int(os.environ.get("KOKORO_PORT", "8880"))
MAX_CHARS = 2000

t0 = time.time()
kokoro = Kokoro(MODEL_FILE, VOICES_FILE)
VOICES = sorted(kokoro.get_voices())
print(f"[kokoro] loaded {len(VOICES)} voices in {time.time() - t0:.1f}s")

app = FastAPI(title="Kokoro TTS (English, Work & Life)")


class SpeechRequest(BaseModel):
    input: str
    voice: str = "af_heart"
    speed: float = Field(1.0, ge=0.5, le=2.0)
    response_format: str = "wav"
    model: str | None = None


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/v1/audio/voices")
def voices():
    return {"voices": VOICES}


@app.post("/v1/audio/speech")
def speech(req: SpeechRequest):
    text = req.input.strip()[:MAX_CHARS]
    if not text:
        raise HTTPException(400, "input is empty")
    if req.voice not in VOICES:
        raise HTTPException(400, f"unknown voice {req.voice}")
    lang = "en-gb" if req.voice.startswith("b") else "en-us"
    start = time.time()
    samples, rate = kokoro.create(text, voice=req.voice, speed=req.speed, lang=lang)
    buf = io.BytesIO()
    sf.write(buf, samples, rate, format="WAV", subtype="PCM_16")
    print(f"[kokoro] {len(text)} chars, {req.voice}, {time.time() - start:.2f}s")
    return Response(buf.getvalue(), media_type="audio/wav", headers={"Cache-Control": "no-store"})


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
