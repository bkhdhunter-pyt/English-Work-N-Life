r"""Local Kokoro text-to-speech server with an OpenAI-compatible API (CPU, offline).

Endpoints (same shape as Kokoro-FastAPI, so either can back the app):
  GET  /health              -> {"status": "healthy"}
  GET  /v1/audio/voices     -> {"voices": [...]}
  POST /v1/audio/speech     {input, voice, speed?, response_format?: "wav"} -> audio/wav
  POST /v1/audio/transcriptions  multipart: file (WAV), prompt?  -> {text, duration, words: [{word, start, end}]}
       Local Whisper (faster-whisper, CPU). Optional: needs `pip install faster-whisper python-multipart`
       and a downloaded model (scripts/tts/setup.ps1 -Whisper). Without them it answers 503.

Run:  .venv-tts\Scripts\python scripts\tts\kokoro_server.py   (listens on 127.0.0.1:8880)
"""
import importlib.util
import io
import os
import threading
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool
from kokoro_onnx import Kokoro
from pydantic import BaseModel, Field

HERE = Path(__file__).resolve().parent
MODELS = HERE / "models"
MODEL_FILE = os.environ.get("KOKORO_MODEL", str(MODELS / "kokoro-v1.0.int8.onnx"))
VOICES_FILE = os.environ.get("KOKORO_VOICES", str(MODELS / "voices-v1.0.bin"))
PORT = int(os.environ.get("KOKORO_PORT", "8880"))
MAX_CHARS = 2000

WHISPER_DIR = MODELS / "whisper"
_chosen = WHISPER_DIR / "MODEL"  # written by setup.ps1 -Whisper
WHISPER_MODEL = os.environ.get("WHISPER_MODEL") or (_chosen.read_text().strip() if _chosen.exists() else "small.en")
WHISPER_THREADS = int(os.environ.get("WHISPER_THREADS", str(min(12, os.cpu_count() or 4))))
MAX_STT_SECONDS = 180
STT_RATE = 16000
# Whisper tends to drop "um"/"uh"; a prompt that contains them makes it keep them (needed for the filler count).
FILLER_PROMPT = "Umm, let me think, uh... so, you know, I mean, er, we restarted the, um, compressor."

t0 = time.time()
kokoro = Kokoro(MODEL_FILE, VOICES_FILE)
VOICES = sorted(kokoro.get_voices())
print(f"[kokoro] loaded {len(VOICES)} voices in {time.time() - t0:.1f}s")

app = FastAPI(title="Kokoro TTS + Whisper STT (English, Work & Life)")

_whisper = None
_whisper_lock = threading.Lock()


def whisper_path() -> str | None:
    """Folder of the downloaded model, or None if faster-whisper or the model is missing (never downloads)."""
    if importlib.util.find_spec("faster_whisper") is None or importlib.util.find_spec("multipart") is None:
        return None
    from faster_whisper.utils import download_model

    try:
        return download_model(WHISPER_MODEL, local_files_only=True, cache_dir=str(WHISPER_DIR))
    except Exception:
        return None


def get_whisper():
    global _whisper
    with _whisper_lock:
        if _whisper is None:
            path = whisper_path()
            if path is None:
                return None
            from faster_whisper import WhisperModel

            t = time.time()
            _whisper = WhisperModel(path, device="cpu", compute_type="int8", cpu_threads=WHISPER_THREADS)
            print(f"[whisper] loaded {WHISPER_MODEL} ({WHISPER_THREADS} threads) in {time.time() - t:.1f}s")
        return _whisper


class SpeechRequest(BaseModel):
    input: str
    voice: str = "af_heart"
    speed: float = Field(1.0, ge=0.5, le=2.0)
    response_format: str = "wav"
    model: str | None = None


@app.get("/health")
def health():
    ready = _whisper is not None or whisper_path() is not None
    return {"status": "healthy", "stt": {"ready": ready, "model": WHISPER_MODEL if ready else None}}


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


def read_audio(data: bytes) -> np.ndarray:
    """WAV/FLAC/OGG bytes -> 16 kHz mono float32 (the app sends 16 kHz mono WAV already)."""
    samples, rate = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    mono = samples.mean(axis=1)
    if rate != STT_RATE and len(mono) > 1:
        n = int(round(len(mono) * STT_RATE / rate))
        mono = np.interp(np.linspace(0, len(mono) - 1, n), np.arange(len(mono)), mono).astype(np.float32)
    return mono


_stt_lock = threading.Lock()


def transcribe(audio: np.ndarray, prompt: str) -> dict:
    """One transcription at a time: the CPU is shared with Kokoro. Runs in a worker thread."""
    with _stt_lock:
        model = get_whisper()
        start = time.time()
        segments, _info = model.transcribe(
            audio,
            language="en",
            word_timestamps=True,
            initial_prompt=prompt,
            condition_on_previous_text=False,
            vad_filter=True,  # skip silence: no made-up text in long pauses (timestamps stay on the original audio)
        )
        words, parts = [], []
        for seg in segments:
            parts.append(seg.text.strip())
            for w in seg.words or []:
                words.append({"word": w.word.strip(), "start": round(w.start, 2), "end": round(w.end, 2)})
        duration = len(audio) / STT_RATE
        print(f"[whisper] {duration:.1f}s audio in {time.time() - start:.1f}s")
        return {"text": " ".join(p for p in parts if p), "duration": round(duration, 2), "words": words}


@app.post("/v1/audio/transcriptions")
async def transcriptions(request: Request):
    if _whisper is None and whisper_path() is None:
        raise HTTPException(503, f"Whisper is not installed (model {WHISPER_MODEL}). Run scripts/tts/setup.ps1 -Whisper")
    form = await request.form()
    upload = form.get("file")
    if upload is None or not hasattr(upload, "read"):
        raise HTTPException(400, "file is missing")
    try:
        audio = read_audio(await upload.read())
    except Exception as e:
        raise HTTPException(400, f"cannot read audio: {e}")
    if len(audio) / STT_RATE > MAX_STT_SECONDS:
        raise HTTPException(413, f"audio longer than {MAX_STT_SECONDS} s")
    prompt = str(form.get("prompt") or FILLER_PROMPT)
    return await run_in_threadpool(transcribe, audio, prompt)


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
