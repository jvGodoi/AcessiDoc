# app/config.py
import os

class Config:
    PASTA_UPLOADS = os.getenv("PASTA_UPLOADS", "uploads")
    PASTA_AUDIO   = os.getenv("PASTA_AUDIO", "static/audio")
    EXTENSOES_PERMITIDAS = {"pdf", "docx", "txt"}

    MAX_CHARS_TTS   = 2800
    PAUSA_TITULO_MS = 200

# prepara pastas
os.makedirs(Config.PASTA_UPLOADS, exist_ok=True)
os.makedirs(Config.PASTA_AUDIO,   exist_ok=True)
