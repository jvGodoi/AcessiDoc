# app/services/textops.py
import re
from typing import List

_RE_END_PUNCT = re.compile(r'[.!?…]\s*$')


def limpar_texto(texto: str) -> str:
    texto = re.sub(r'-\s*\n\s*', '', texto)
    texto = re.sub(r'[ \t]+', ' ', texto)
    texto = re.sub(r'\s*\n\s*', '\n', texto)
    texto = re.sub(r'\n{2,}', '\n', texto)
    return texto.strip()


def fatiar_por_limite(texto: str, limite: int = 2000):
    # Normaliza caracteres que quebram o TTS
    texto = texto.replace("\x00", "").replace("\u200b", "")

    # Separa por pontos
    partes = texto.split(".")
    atual = ""

    for parte in partes:
        parte = parte.strip()

        if not parte:
            continue  # evita chunks vazios (causa 401)

        # reconstrói adicionando ponto
        frase = parte + ". "

        # Se passar do limite, yield o atual e começa outro
        if len(atual) + len(frase) > limite:
            yield atual.strip()
            atual = frase
        else:
            atual += frase

    # Último bloco
    if atual.strip():
        yield atual.strip()
