# app/services/pipeline.py
import os
import time
from pathlib import Path
from typing import Optional, Callable
from urllib.parse import quote

from ..config import Config
from ..utils.files import wait_file_stable, probe_duration_ms
from ..services.extract import extrair_texto
from ..services.textops import limpar_texto
from ..services.lang import detectar_idioma, escolher_voz_fallback
from catalogo_vozes import vozes_por_idioma, voz_padrao_para_idioma, como_voz_publica
from .structure_pdf import pdf_linhas_com_flags
from .structure_docx import docx_paragrafos_com_flags
from .structure_txt import txt_linhas_com_flags
from .textops import fatiar_por_limite

from .tts import sintetizar_itens_com_pausa


def _compactar_itens(itens: list[dict]) -> list[dict]:
    import re
    saida = []
    buf = []

    def flush():
        nonlocal buf
        if buf:
            par = " ".join(buf)
            par = re.sub(r'-\s+\b', '', par)
            par = re.sub(r'\s{2,}', ' ', par).strip()
            if par:
                saida.append({"text": par, "is_title": False})
            buf = []
    for it in itens:
        t = (it["text"] or "").strip()
        if it["is_title"]:
            flush()
            saida.append({"text": t, "is_title": True})
        else:
            if t == "":
                flush()
            else:
                buf.append(t)
    flush()
    return saida


def _expandir_itens(itens: list[dict], max_chars: int) -> list[dict]:
    out = []
    for it in itens:
        if it["is_title"]:
            out.append(it)
        else:
            for p in fatiar_por_limite(it["text"], max_chars):
                out.append({"text": p, "is_title": False})
    return out


def converter_arquivo(caminho_upload: str, genero_preferido: Optional[str], voz_usuario: Optional[str],
                      on_chunk: Optional[Callable[[int, int], None]] = None,
                      job_cancel_check: Optional[Callable[[], None]] = None) -> dict:
    inicio = time.time()
    nome_seguro = os.path.basename(caminho_upload)
    stem = Path(nome_seguro).stem
    ext = nome_seguro.rsplit(".", 1)[1].lower()

    texto_bruto = extrair_texto(caminho_upload)
    texto = limpar_texto(texto_bruto)
    if len(texto) < 1:
        raise ValueError(
            "Não foi possível extrair texto do arquivo (nem via OCR).")

    idioma = detectar_idioma(texto)

    vozes_disp = vozes_por_idioma(idioma)

    def voz_valida(vshort: str) -> bool:
        return any(vshort == v["shortName"] for v in vozes_disp)

    if voz_usuario and voz_valida(voz_usuario):
        voz_escolhida = voz_usuario
    else:
        voz_escolhida = voz_padrao_para_idioma(
            idioma, genero_preferido) or escolher_voz_fallback(idioma, genero_preferido)

    nome_armazenado = f"{stem}_{int(time.time())}.mp3"
    nome_download = f"{stem}.mp3"
    caminho_saida = os.path.join(Config.PASTA_AUDIO, nome_armazenado)

    if ext == "pdf":
        itens = pdf_linhas_com_flags(caminho_upload)
        if not any(it["text"] for it in itens):
            from .structure_txt import txt_linhas_com_flags as _txt
            itens = _txt(texto)
    elif ext == "docx":
        itens = docx_paragrafos_com_flags(caminho_upload)
    else:  # txt
        itens = txt_linhas_com_flags(texto)

    itens = _compactar_itens(itens)
    itens = _expandir_itens(itens, Config.MAX_CHARS_TTS)

    sintetizar_itens_com_pausa(
        itens, voz_escolhida, caminho_saida, Config.PAUSA_TITULO_MS,
        on_chunk=on_chunk, job_cancel_check=job_cancel_check
    )

    wait_file_stable(caminho_saida)
    dur_ms = probe_duration_ms(caminho_saida)
    if dur_ms < 500:
        try:
            os.remove(caminho_saida)
        except Exception:
            pass
        raise RuntimeError("Falha ao gerar áudio (duração inválida).")

    audio_path = f"/audio/{nome_armazenado}"
    print(
        f"[INFO] Conversão concluída em {time.time()-inicio:.2f}s para '{nome_seguro}'")

    return {
        "ok": True,
        "filename": nome_seguro,
        "detected_language": idioma,
        "voice": voz_escolhida,
        "available_voices": [como_voz_publica(v) for v in vozes_disp],
        "audio_stream_url": audio_path,
        "audio_download_url": f"{audio_path}?dl={quote(nome_download)}"
    }
