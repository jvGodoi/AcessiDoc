# app/jobs/cancel.py
import threading

CANCEL: dict[str, threading.Event] = {}

def job_new(job_id: str) -> None:
    CANCEL[job_id] = threading.Event()

def job_cancel(job_id: str) -> bool:
    ev = CANCEL.get(job_id)
    if not ev: return False
    ev.set(); return True

def job_cancelled(job_id: str) -> bool:
    ev = CANCEL.get(job_id)
    return bool(ev and ev.is_set())

def raise_if_cancelled(job_id: str | None):
    if job_id and job_cancelled(job_id):
        raise RuntimeError("JOB_CANCELLED")
