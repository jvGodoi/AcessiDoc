# app/services/structure_txt.py
import re
from typing import List, Dict

_RE_ENUM = re.compile(r'^\s*(?:\d+[\.)]|[IVXLCM]+\.)\s+', re.IGNORECASE)


def txt_linhas_com_flags(texto: str) -> List[Dict]:
    itens = []
    for ln in texto.splitlines():
        t = (ln or "").strip()
        if not t:
            continue
        is_title = False
        if len(t) <= 90 and not re.search(r'[.!?…]$', t):
            if _RE_ENUM.match(t):
                is_title = True
            else:
                words = t.split()
                if len(words) >= 2:
                    letters = re.sub(r'[^A-Za-zÁ-ú]', '', t)
                    frac_upper = (
                        sum(1 for c in letters if c.isupper())/len(letters)) if letters else 0.0
                    title_case = sum(w[:1].isupper()
                                     for w in words) >= max(1, len(words)-1)
                    pouca_pont = not re.search(r'[,:;]', t)
                    if (frac_upper >= 0.6 or title_case) and pouca_pont:
                        is_title = True
        itens.append({"text": t, "is_title": is_title})
    return itens
