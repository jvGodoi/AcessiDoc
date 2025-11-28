# app/services/structure_pdf.py
import re, fitz
from typing import List, Dict

_RE_ENUM = re.compile(r'^\s*(?:\d+[\.)]|[IVXLCM]+\.)\s+', re.IGNORECASE)
_RE_END = re.compile(r'[.!?…]\s*$')

def _is_bold_fontname(font_name: str) -> bool:
    f = (font_name or "").lower()
    return any(w in f for w in ("bold","semibold","black","heavy","medium"))

def _looks_like_title_line(text: str) -> bool:
    t = (text or "").strip()
    if not t: return False
    if _RE_ENUM.match(t): return True
    if len(t.split()) <= 12 and not _RE_END.search(t):
        return not re.search(r'[,:;]$', t)
    return False

def pdf_linhas_com_flags(caminho_pdf: str) -> List[Dict]:
    itens: List[Dict] = []
    doc = fitz.open(caminho_pdf)
    try:
        for pno in range(len(doc)):
            page = doc[pno]
            d = page.get_text("dict")
            sizes = [span["size"]
                     for b in d.get("blocks", [])
                     if b.get("type",0)==0
                     for ln in b.get("lines",[])
                     for span in ln.get("spans",[])
                     if (span.get("text") or "").strip()]
            if sizes:
                mu = sum(sizes)/len(sizes)
                var = sum((s-mu)*(s-mu) for s in sizes)/len(sizes)
                sigma = (var ** 0.5) or 1.0
                z1 = mu + 0.8*sigma
            else:
                z1 = 0.0

            for b in d.get("blocks", []):
                if b.get("type",0)!=0: continue
                for ln in b.get("lines", []):
                    spans = [s for s in ln.get("spans", []) if (s.get("text") or "").strip()]
                    if not spans: continue
                    line_text = "".join(s["text"] for s in spans).strip()
                    if not line_text: continue
                    max_size = max(s["size"] for s in spans)
                    any_bold = any(_is_bold_fontname(s.get("font","")) for s in spans)
                    size_ok = max_size >= z1
                    looks_title = _looks_like_title_line(line_text)
                    short_line = len(line_text) <= 80
                    score = (2.0 if size_ok else 0.0) + (1.0 if any_bold else 0.0) + (1.0 if looks_title else 0.0) + (0.5 if short_line else 0.0)
                    is_title = score >= 2.0
                    itens.append({"text": line_text, "is_title": is_title})
            itens.append({"text": "", "is_title": False})
    finally:
        try: doc.close()
        except Exception: pass

    # compacta quebras
    saida=[]
    for it in itens:
        t=(it["text"] or "").strip()
        if not t:
            if saida and saida[-1]["text"]=="": continue
            saida.append({"text":"","is_title":False})
        else:
            saida.append({"text":t,"is_title":it["is_title"]})
    return saida
