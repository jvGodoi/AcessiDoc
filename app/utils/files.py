# app/utils/files.py
import os
import re
from pydub import AudioSegment


def extensao_permitida(nome_arquivo: str, permitidas: set[str]) -> bool:
    return "." in nome_arquivo and nome_arquivo.rsplit(".", 1)[1].lower() in permitidas


def wait_file_stable(path: str, checks: int = 5, sleep_s: float = 0.15) -> bool:
    import time
    last = -1
    stable = 0
    for _ in range(50):
        try:
            size = os.path.getsize(path)
        except FileNotFoundError:
            time.sleep(sleep_s)
            continue
        if size == last:
            stable += 1
            if stable >= checks:
                return True
        else:
            stable = 0
            last = size
        time.sleep(sleep_s)
    return False


def probe_duration_ms(path: str) -> int:
    try:
        return len(AudioSegment.from_file(path))
    except Exception:
        return 0


RANGE_RE = re.compile(r"bytes=(\d+)-(\d*)")
