# app/services/extract.py
import os
import fitz               # PyMuPDF -> Usada para ler e extrair texto de arquivos PDF
from docx import Document # python-docx -> Usada para ler arquivos do Word(.docx)
import pytesseract  # Tesseract OCR -> Reconhece texto em imagens ou PDFs escaneados.
import pypdfium2 as pdfium # Pdfium -> Renderiza páginas de PDF em imagens (para o OCR funcionar).
from .lang import tess_lang_for # Função auxiliar que converte idioma detectado para o formato usado pelo tesseract

# ==================
# Função auxiliar: Realiza OCR (reconhecimento de texto em imagem)
# em todas as páginas de um PDF. É chamada somente se o PDF não tiver texto digital (ou seja, for um PDF escaneado)
# ==================
def _ocr_pdf_all_pages(caminho_pdf: str, detected_lang: str, render_dpi: int = 200) -> str:
    # Converte o código de idioma detectado ('pt', 'en', etc.)
    # Para o formato aceito pelo tesseract ('por', 'eng', etc)
    lang = tess_lang_for(detected_lang)
    textos = [] # Lista para armazenar o texto extraído de cada página
    pdf = pdfium.PdfDocument(caminho_pdf) # Abre o PDF com o Pdfium
    try:
        # Itera por todas as páginas do PDF
        for i in range(len(pdf)):
            page = pdf[i] # Pega a página atual
            # Renderiza a página como imagem (em formato PIL),
            # Ajustando a resolução (DPI) para melhorar a precisão do OCR
            pil_img = page.render(scale=render_dpi/72).to_pil()
            # Usa o tesseract para tentar extrair o texto da imagem da página
            txt = pytesseract.image_to_string(pil_img, lang=lang) or ""
            # Adiciona o texto da página na lista, removendo espaços extras
            textos.append(txt.strip())
    finally:
        # Fecha o PDF corretamente, mesmo que ocorra algum erro no processo.
        try: 
            pdf.close()
        except Exception: 
            pass
    # junta todos os textos das páginas em uma única string e retorna
    return "\n".join(textos).strip()


# ==================
# Função Principal: extrai texto de diferentes tipos de arquivos
# (PDF, Docx e TXT). É a porta de entrada para o processo de leitura.
# ==================
def extrair_texto(caminho: str) -> str:
    # Óbtem a extensão do arquivo (ex: 'pdf', 'docx', 'txt')
    ext = caminho.rsplit('.',1)[1].lower()
    # Caso 1 -> PDF
    if ext == "pdf":
        try:
            # Tenta abrir o PDF com PyMuPDF
            with fitz.open(caminho) as doc:
                # Extrai o texto de cada página do PDF (modo 'text')
                partes = [(p.get_text("text") or "") for p in doc]
            # Junta todo o texto extraído em uma única string
            texto = "\n".join(partes).strip()
        except Exception:
            # caso ocorra algum erro
            # o texto é definido como vazio para tentar o OCR depois
            texto = ""
            # se o texto extraído for suficientemente grande (>= 50 caracteres),
            # considera que o PDF é "legivel" e retorna esse texto diretamente.
        if len(texto) >= 50:
            return texto
        # se o texto for pequeno ou inexistente, provavelmente o PDF é escaneado.
        # Usa o OCR para extrair o texto das imagens das páginas
        # Assume o idioma português (pt) por padrão
        return _ocr_pdf_all_pages(caminho, "pt")
    
    #  ==================
    # Caso 2 -> docx (word)
    if ext == "docx":
        # Abre o documento Word usando python-docx
        doc = Document(caminho)
        # Extrai o texto de cada parágrago e junta com quebras de linha
        return "\n".join(p.text for p in doc.paragraphs)
    ## ==================
    # Caso 3 -> TXT (texto puro)
    if ext == "txt":
        # Abre o arquivo de texto simples em modo de leitura
        # e ignora erros de codificação, caso existam
        with open(caminho, "r", encoding="utf-8", errors="ignore") as f:
            return f.read()
    # Caso não seja nenhum dos formatos suportados
    raise ValueError("Formato de arquivo não suportado.")
