# app/services/structure_docx.py
import re
from typing import List, Dict, Optional
from docx import Document

_HEADING_KEYS = {
    'heading 1', 'heading 2', 'heading 3', 'heading 4', 'heading 5', 'heading 6',
    'title', 'subtitle', 'título 1', 'título 2', 'título 3', 'título 4', 'título', 'subtítulo',
    'titulo 1', 'titulo 2', 'titulo 3', 'titulo', 'subtitulo'
}


def _bold_ratio(paragraph) -> float:
    total = 0
    bolds = 0
    for run in paragraph.runs:
        txt = run.text or ""
        n = len(txt.strip())
        if n == 0:
            continue
        total += n
        if bool(run.bold):
            bolds += n
    return (bolds/total) if total else 0.0


def _outline_level_from_xml(paragraph) -> Optional[int]:
    try:
        pPr = paragraph._p.pPr
        if pPr is not None and pPr.outlineLvl is not None:
            return int(pPr.outlineLvl.val)
    except Exception:
        pass
    return None


def _provavel_titulo(txt: str) -> bool:
    s = (txt or "").strip()
    if not s:
        return False
    if len(s) <= 90 and not re.search(r'[.!?…]$', s):
        letters = re.sub(r'[^A-Za-zÁ-ú]', '', s)
        frac_mai = (sum(1 for c in letters if c.isupper()) /
                    len(letters)) if letters else 0.0
        title_case = sum(w[:1].isupper()
                         for w in s.split() if w) >= max(1, len(s.split())-1)
        pouca_pont = not re.search(r'[,:;]', s)
        if frac_mai >= 0.6 or title_case:
            return pouca_pont
    return False


def docx_paragrafos_com_flags(caminho_docx: str) -> List[Dict]:
    doc = Document(caminho_docx)
    itens = []
    for p in doc.paragraphs:
        txt = (p.text or "").strip()
        if not txt:
            continue
        try:
            estilo = (p.style.name or "").strip().lower()
        except Exception:
            estilo = ""
        outline = _outline_level_from_xml(p)
        is_heading = (estilo in _HEADING_KEYS) or (
            outline is not None and 0 <= outline <= 5)
        heuristica = _provavel_titulo(txt) or (
            _bold_ratio(p) >= 0.6 and len(txt) <= 90)
        itens.append({"text": txt, "is_title": bool(is_heading or heuristica)})
    return itens
