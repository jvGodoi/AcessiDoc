# app/blueprints/convert_sync.py
import os, time, json
from pathlib import Path
from flask import Blueprint, request, jsonify
from werkzeug.utils import secure_filename
from ..config import Config
from ..utils.files import extensao_permitida
from ..services.pipeline import converter_arquivo

bp = Blueprint("convert_sync", __name__)

@bp.post("/convert")
def convert():
    if "file" not in request.files:
        return jsonify(error="Nenhum arquivo enviado."), 400
    arquivo = request.files["file"]
    if arquivo.filename == "":
        return jsonify(error="Nenhum arquivo selecionado."), 400
    if not extensao_permitida(arquivo.filename, Config.EXTENSOES_PERMITIDAS):
        return jsonify(error="Extensão não suportada."), 400

    nome_seguro = secure_filename(arquivo.filename)
    caminho_upload = os.path.join(Config.PASTA_UPLOADS, nome_seguro)
    arquivo.save(caminho_upload)

    try:
        if os.path.getsize(caminho_upload) == 0:
            os.remove(caminho_upload)
            return jsonify(error="O arquivo enviado está vazio (0 bytes)."), 400

        genero_preferido = request.form.get("preferred_gender")
        voz_usuario = request.form.get("voice")

        result = converter_arquivo(caminho_upload, genero_preferido, voz_usuario)
        result["v"] = str(int(time.time() * 1000))  # cache buster
        return jsonify(result)
    except Exception as e:
        return jsonify(error=str(e)), 500
    finally:
        try: os.remove(caminho_upload)
        except Exception: pass
