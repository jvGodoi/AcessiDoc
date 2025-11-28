# app/services/tts.py
import os, shutil, tempfile, asyncio
from typing import List, Callable, Optional
import edge_tts
from pydub import AudioSegment
from .textops import fatiar_por_limite

async def _sintetizar_bloco_async(texto: str, voz: str, caminho_mp3: str, tentativas: int = 3):
    ultimo = None
    for _ in range(tentativas):
        try:
            comm = edge_tts.Communicate(texto, voice=voz)
            await comm.save(caminho_mp3); return
        except Exception as e:
            ultimo = e
            await asyncio.sleep(0.8)
    raise RuntimeError(f"Falha ao sintetizar: {ultimo}")

def _juntar_mp3(partes: List[str], destino: str):
    combinado = AudioSegment.silent(duration=0)
    for p in partes:
        combinado += AudioSegment.from_file(p, format="mp3")
    combinado.export(
        destino, format="mp3", bitrate="128k",
        parameters=["-acodec","libmp3lame","-b:a","128k","-ar","44100","-ac","2","-write_xing","0"]
    )

def sintetizar_texto_grande_para_mp3(texto: str, voz: str, out_path: str,
                                     max_chars: int,
                                     on_chunk: Optional[Callable[[int,int],None]]=None):
    blocos = fatiar_por_limite(texto, max_chars)
    if not blocos:
        AudioSegment.silent(duration=1000).export(out_path, format="mp3")
        return
    tmp = tempfile.mkdtemp(prefix="tts_parts_")
    files=[]
    try:
        total=len(blocos)
        for i, bloco in enumerate(blocos, 1):
            parte = os.path.join(tmp, f"parte_{i:04d}.mp3")
            asyncio.run(_sintetizar_bloco_async(bloco, voz, parte))
            files.append(parte)
            if on_chunk: on_chunk(i, total)
        _juntar_mp3(files, out_path)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

def sintetizar_itens_com_pausa(
    itens: List[dict], voz: str, caminho_saida: str, pausa_ms: int,
    on_chunk: Optional[Callable[[int,int],None]] = None,
    job_cancel_check: Optional[Callable[[], None]] = None
):
    if not itens:
        AudioSegment.silent(duration=800).export(caminho_saida, format="mp3")
        return

    tmp = tempfile.mkdtemp(prefix="tts_titles_")
    parts: List[str|tuple] = []
    try:
        total=len(itens)
        for idx, it in enumerate(itens, 1):
            if job_cancel_check: job_cancel_check()
            p = os.path.join(tmp, f"parte_{idx:04d}.mp3")
            asyncio.run(_sintetizar_bloco_async(it["text"], voz, p))
            parts.append(p)
            if it["is_title"]:
                parts.append(("silence", pausa_ms))
            if on_chunk: on_chunk(idx, total)

        combinado = AudioSegment.silent(duration=0)
        for entry in parts:
            if job_cancel_check: job_cancel_check()
            if isinstance(entry, tuple) and entry[0]=="silence":
                combinado += AudioSegment.silent(duration=int(entry[1]))
            else:
                combinado += AudioSegment.from_file(entry, format="mp3")
        combinado.export(
            caminho_saida, format="mp3", bitrate="128k",
            parameters=["-acodec","libmp3lame","-b:a","128k","-ar","44100","-ac","2","-write_xing","0"]
        )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
