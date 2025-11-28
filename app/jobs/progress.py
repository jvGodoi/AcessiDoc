# app/jobs/progress.py
from typing import Dict

_PROGRESS: Dict[str, Dict] = {}

# Atualiza o Progresso
def set_progress(job_id: str, value: int, stage: str = "") -> None:
    _PROGRESS[job_id] = {
        **_PROGRESS.get(job_id, {}),
        "value": max(0, min(100, int(value))),
        "stage": stage or _PROGRESS.get(job_id, {}).get("stage", "")
    }

# Marca o término da tarefa
def finish_progress(job_id: str, result: dict) -> None:
    _PROGRESS[job_id] = {
        **_PROGRESS.get(job_id, {}),
        "value": 100, "stage": "Concluído", "done": True, "result": result or {}
    }

# Marca a tarefa como cancelada
def finish_cancelled(job_id: str) -> None:
    cur = _PROGRESS.get(job_id, {})
    _PROGRESS[job_id] = {
        **cur, "value": min(100, int(cur.get("value", 0))),
        "stage": "Cancelado", "done": True, "cancelled": True,
        "result": {"cancelled": True}
    }
