# app/blueprints/audio.py
import os
from flask import Blueprint, request, jsonify, make_response
from ..config import Config
from ..utils.files import RANGE_RE

bp = Blueprint("audio", __name__)

@bp.get("/audio/<path:filename>")
def obter_audio(filename):
    caminho = os.path.join(Config.PASTA_AUDIO, filename)
    if not os.path.isfile(caminho):
        return jsonify({"error": "Arquivo não encontrado"}), 404

    file_size = os.path.getsize(caminho)
    range_header = request.headers.get("Range")
    dl = request.args.get("dl")

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-cache",
    }
    if dl:
        nome_download = dl if "." in dl else f"{dl}.mp3"
        headers["Content-Disposition"] = f'attachment; filename="{nome_download}"'

    if not range_header:
        with open(caminho,"rb") as f: data=f.read()
        headers["Content-Length"] = str(file_size)
        return make_response(data, 200, headers)

    m = RANGE_RE.search(range_header)
    if m:
        g1, g2 = m.groups()
        byte1 = int(g1) if g1 else 0
        byte2 = int(g2) if g2 else file_size-1
    else:
        byte1, byte2 = 0, file_size-1
    if byte2 is None or byte2 >= file_size: byte2 = file_size-1
    length = byte2 - byte1 + 1

    with open(caminho,"rb") as f:
        f.seek(byte1); data = f.read(length)

    headers["Content-Range"]  = f"bytes {byte1}-{byte2}/{file_size}"
    headers["Content-Length"] = str(length)
    return make_response(data, 206, headers)
