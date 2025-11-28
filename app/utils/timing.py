# app/blueprints/convert_async.py (dentro de _thread_worker)
from ..utils.timing import ETA


def mk_on_chunk(start=40, end=95, total=None):
    span = max(1, end - start)
    eta = ETA(total_steps=total or 1)

    def _on_chunk(idx: int, total_steps: int):
        eta.total = total_steps
        eta.step()
        pct = start + int((idx / max(1, total_steps)) * span)
        remaining = eta.eta_ms()
        # exibe ETA no stage
        set_progress(job_id, min(
            pct, end), f"Gerando áudio ({idx}/{total_steps}) · ETA {format_ms(remaining)}")
    return _on_chunk
