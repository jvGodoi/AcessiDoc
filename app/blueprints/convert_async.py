# app/blueprints/convert_async.py
import os
import uuid
import time
import threading
import json
from flask import Blueprint, request, jsonify, Response, stream_with_context
from werkzeug.utils import secure_filename
from ..config import Config
from ..utils.files import extensao_permitida
from ..services.pipeline import converter_arquivo
from ..jobs.progress import _PROGRESS, set_progress, finish_progress, finish_cancelled
from ..jobs.cancel import job_new, job_cancel, raise_if_cancelled

bp = Blueprint("convert_async", __name__)


def _thread_worker(job_id: str, caminho_upload: str, tmpdir: str, genero: str | None, voz: str | None):
    try:
        set_progress(job_id, 5, "Lendo arquivo")
        if os.path.getsize(caminho_upload) == 0:
            raise ValueError("Arquivo vazio (0 bytes).")

        def mk_on_chunk(start=40, end=95):
            span = max(1, end - start)

            def _on_chunk(idx: int, total: int):
                raise_if_cancelled(job_id)
                if total <= 0:
                    return
                pct = start + int((idx / total) * span)
                set_progress(job_id, min(pct, end),
                             f"Gerando áudio ({idx}/{total})")
            return _on_chunk

        def cancel_check():
            raise_if_cancelled(job_id)

        set_progress(job_id, 20, "Processando")
        result = converter_arquivo(
            caminho_upload, genero, voz,
            on_chunk=mk_on_chunk(),
            job_cancel_check=cancel_check
        )

        # >>> IMPORTANTE: garante cache-buster também no fluxo assíncrono (voz)
        result["v"] = str(int(time.time() * 1000))

        set_progress(job_id, 97, "Finalizando")
        finish_progress(job_id, result)

    except RuntimeError as e:
        if str(e) == "JOB_CANCELLED":
            finish_cancelled(job_id)
        else:
            _PROGRESS[job_id] = {
                "value": 100, "stage": f"Erro: {e}",
                "done": True, "result": {"error": str(e)}
            }
    except Exception as e:
        _PROGRESS[job_id] = {
            "value": 100, "stage": f"Erro: {e}",
            "done": True, "result": {"error": str(e)}
        }
    finally:
        try:
            os.remove(caminho_upload)
        except Exception:
            pass
        try:
            import shutil
            shutil.rmtree(tmpdir, ignore_errors=True)
        except Exception:
            pass


@bp.post("/converter_async")
def converter_async():
    if "file" not in request.files:
        return jsonify(error="Nenhum arquivo enviado."), 400
    arquivo = request.files["file"]
    if arquivo.filename == "":
        return jsonify(error="Nenhum arquivo selecionado."), 400
    if not extensao_permitida(arquivo.filename, Config.EXTENSOES_PERMITIDAS):
        return jsonify(error="Extensão não suportada."), 400

    job_id = str(uuid.uuid4())
    _PROGRESS[job_id] = {"value": 0, "stage": "Iniciando", "done": False}
    job_new(job_id)

    import tempfile
    tmpdir = tempfile.mkdtemp(prefix=f"conv_{job_id}_")
    caminho_upload = os.path.join(tmpdir, secure_filename(arquivo.filename))
    arquivo.save(caminho_upload)

    genero = request.form.get("preferred_gender")
    voz = request.form.get("voice")

    th = threading.Thread(
        target=_thread_worker,
        args=(job_id, caminho_upload, tmpdir, genero, voz),
        daemon=True
    )
    th.start()

    return jsonify({"job_id": job_id})


@bp.post("/cancel/<job_id>")
def cancelar_job(job_id: str):
    from ..jobs.cancel import job_cancel
    ok = job_cancel(job_id)
    if not ok:
        return jsonify({"ok": False, "error": "not-found"}), 404
    set_progress(job_id, _PROGRESS.get(
        job_id, {}).get("value", 0), "Cancelando…")
    return jsonify({"ok": True})


@bp.get("/progress/<job_id>")
def progress(job_id: str):
    @stream_with_context
    def event_stream():
        last_value = None
        heartbeat_every = 15
        last_beat = time.time()
        while True:
            data = _PROGRESS.get(
                job_id, {"value": 0, "stage": "Aguardando…", "done": False})
            if data.get("value") != last_value or data.get("done"):
                yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
                last_value = data.get("value")
                if data.get("done"):
                    break
            if time.time() - last_beat >= heartbeat_every:
                yield ": keep-alive\n\n"
                last_beat = time.time()
            time.sleep(0.3)

    resp = Response(event_stream(), mimetype="text/event-stream")
    # Mantive no-cache; se quiser ser mais estrito, pode usar "no-store".
    resp.headers["Cache-Control"] = "no-cache"
    resp.headers["Connection"] = "keep-alive"
    resp.headers["X-Accel-Buffering"] = "no"
    return resp
