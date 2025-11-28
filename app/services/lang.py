# app/services/lang.py
from langdetect import detect

VOZES_MASC = {
    "pt": "pt-BR-AntonioNeural",
    "en": "en-US-GuyNeural",
    "es": "es-ES-AlvaroNeural",
    "fr": "fr-FR-HenriNeural",
    "de": "de-DE-ConradNeural",
    "it": "it-IT-DiegoNeural",
    "ru": "ru-RU-DmitryNeural",
}

VOZES_FEM = {
    "pt": "pt-BR-FranciscaNeural",
    "en": "en-US-JennyNeural",
    "es": "es-ES-ElviraNeural",
    "fr": "fr-FR-DeniseNeural",
    "de": "de-DE-KatjaNeural",
    "it": "it-IT-IsabellaNeural",
    "ru": "ru-RU-SvetlanaNeural",
}

TESS_LANG_MAP = {"pt": "por", "en": "eng", "es": "spa",
                 "fr": "fra", "de": "deu", "it": "ita", "ru": "rus"}


def detectar_idioma(texto: str) -> str:
    try:
        return detect(texto)
    except Exception:
        return "pt"


def tess_lang_for(detected_lang: str) -> str:
    base = (detected_lang or "pt").split("-")[0].lower()
    return TESS_LANG_MAP.get(base, "por")


def escolher_voz_fallback(idioma: str, genero_preferido: str | None) -> str:
    lang = (idioma or "pt").split("-")[0].lower()
    if genero_preferido == "Female":
        return VOZES_FEM.get(lang, VOZES_FEM["pt"])
    if genero_preferido == "Male":
        return VOZES_MASC.get(lang, VOZES_MASC["pt"])
    return VOZES_MASC.get(lang, VOZES_MASC["pt"])
