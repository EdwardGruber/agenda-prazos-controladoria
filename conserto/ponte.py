"""Ponte comum do conserto (CLAUDE.md, "Conserto"): monta o pacote que o `revisor-gemini` e o `revisor-gpt` levam ao
modelo de fora e cuida do arquivo do --saida. Não se roda sozinho: revisor_gemini.py e revisor_gpt.py o importam.
Adaptado das pontes do projeto modelo (modelos-docx/julgador_gemini.py e julgador_gpt.py), só com o papel de revisor.

O pacote (montar) é só texto: o adaptador (o modelo roda fora do Claude Code), o corpo de .claude/agents/revisor.md sem
o frontmatter (a fonte única do método, da gravidade e dos formatos de relatório), o CLAUDE.md inteiro (anexo de
regras), o pedido de revisão e os arquivos do alvo. O anexo do projeto é identificado pelo caminho relativo à raiz; o de
fora do projeto (pedido, diff e fotografias do conserto, no scratchpad), só pelo nome do arquivo, com as pastas de cima
só quando preciso para distinguir dois anexos (rotulos_do_pacote): o caminho das pastas deste computador não sai dele.
O CLAUDE.md pedido também como arquivo do alvo não se repete.

Recusas, todas antes de qualquer envio (código 2):
- pelo nome, antes de ler o conteúdo, o arquivo que pode guardar segredo: os padrões de PADROES_SEGREDO, os mesmos que o
  .gitignore bloqueia (.env*, .clasp.json, .clasprc.json, credenciais, tokens, chaves, Neon), e settings.local.json;
  o nome conferido é o indicado e também o do arquivo a que um link leva;
- o arquivo que pode trazer dado real do escritório: planilha (.xlsx, .xls, .xlsm, .ods), .csv que não esteja numa
  pasta sample-data/ e qualquer arquivo dentro de uma pasta data-real/ (dados reais ficam só no Google Drive);
- o anexo que não é de texto (EXTENSOES_TEXTO): PDF, imagem, .docx;
- o --saida dentro do projeto, com caractere que o Windows não aceita em nome de arquivo (< > : " | ? * ou caractere de
  controle; os dois-pontos só valem na letra da unidade), que já existe ou em pasta que não existe.

O --saida é criado com criação exclusiva logo antes do envio e fica aberto, vazio, até o relatório chegar (Saida): o
script nunca grava por cima de arquivo que não criou. Se o envio falhar, o arquivo vazio é apagado (só o que ele mesmo
reservou, conferido pela identidade; se o nome já for de outro arquivo, não apaga e avisa). Se a gravação falhar depois
da resposta (erro de disco, ou caractere que o UTF-8 não grava), o relatório sai assim mesmo na saída padrão e o script
sai com 5. O 5 só sai com relatório na saída padrão: nunca com --simular (a simulação que não grava sai com 2).

SIGILO: o pacote sai deste computador para o Google ou para a OpenAI. Só vão código, esquema, agentes e os dados
fictícios de sample-data/.
"""
import fnmatch
import os
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

PREFIXO = "revisor"    # prefixo das linhas de log; cada ponte troca pelo seu (revisor-gemini, revisor-gpt)
DESTINO = "para fora"  # para onde o conteúdo sai; cada ponte troca pelo seu ("ao Google", "à OpenAI")

ADAPTADOR = """Você roda fora do Claude Code, sem ferramentas para rodar comandos. O pedido de revisão e os arquivos do \
alvo vêm anexados neste texto, cada anexo identificado pelo caminho relativo à raiz do projeto ou, se for de fora dele, \
pelo nome do arquivo, junto com o CLAUDE.md inteiro. Onde as instruções abaixo mandam usar PowerShell, Read ou Grep, \
consulte os anexos. O que você só confirmaria rodando algo (testes, scripts, git) fica como PROVÁVEL. Responda em \
português, só com o relatório no formato pedido.

--- INSTRUÇÕES DO REVISOR ---
"""
ABERTURA = "Faça a revisão descrita no pedido de revisão abaixo. Seguem os anexos.\n"
FINAL = "Responda só com o relatório no formato pedido."

EXTENSOES_TEXTO = (".md", ".txt", ".js", ".mjs", ".cjs", ".gs", ".html", ".css", ".json", ".webmanifest", ".yml",
                   ".yaml", ".toml", ".diff", ".patch", ".ps1", ".py", ".sh", ".csv", ".example", "")
# Os mesmos padrões que o .gitignore bloqueia como segredo, mais o settings.local.json do Claude Code.
PADROES_SEGREDO = (".env*", "*.env", ".clasp.json", ".clasprc.json", "credentials*.json", "*secret*.json",
                   "*token*.json", "*.pem", "*.key", "*neon*.json", "*neon*.txt", "*neon*.key", "*neon*.conf",
                   "neon-credentials*", "database-credentials*", "settings.local.json")
PLANILHAS = (".xlsx", ".xls", ".xlsm", ".ods")
INVALIDOS_NO_WINDOWS = re.compile(r'[<>:"|?*\x00-\x1f]')


def falhar(msg, codigo=2):
    print(f"ERRO: {msg}", file=sys.stderr)
    sys.exit(codigo)


def rotulo(p):
    try:
        return p.relative_to(RAIZ).as_posix()
    except ValueError:
        return str(p)


def recusar(p):
    """Recusas pelo nome e pelo lugar do arquivo, antes de ler o conteúdo (código 2): segredo, dado real e anexo que
    não é de texto."""
    nome = p.name.lower()
    if any(fnmatch.fnmatchcase(nome, padrao) for padrao in PADROES_SEGREDO):
        falhar(f"{rotulo(p)}: o arquivo pode conter segredo (chave, token, credencial) e não é enviado {DESTINO} "
               "(os arquivos que o .gitignore bloqueia como segredo nunca vão como anexo)")
    pastas = [parte.lower() for parte in p.parts[:-1]]
    ext = p.suffix.lower()
    if "data-real" in pastas or ext in PLANILHAS or (ext == ".csv" and "sample-data" not in pastas):
        falhar(f"{rotulo(p)}: o arquivo pode trazer dado real do escritório (planilha, exportação) e não é enviado "
               f"{DESTINO}; só os dados fictícios de sample-data/ vão como anexo")
    if ext not in EXTENSOES_TEXTO:
        falhar(f"tipo de arquivo não suportado ({ext}): {rotulo(p)}. Só vão anexos de texto "
               f"({', '.join(e or 'sem extensão' for e in EXTENSOES_TEXTO)})")


def caminho(arg):
    """O arquivo indicado (absoluto, relativo à pasta atual ou à raiz do projeto), resolvido, depois das recusas: pelo
    nome indicado e pelo nome do arquivo a que um link leva."""
    p = pathlib.Path(arg)
    if not p.exists() and not p.is_absolute() and (RAIZ / p).exists():
        p = RAIZ / p
    recusar(p)
    if not p.is_file():
        falhar(f"arquivo não encontrado: {arg}")
    real = p.resolve()
    recusar(real)
    return real


def rotulos_do_pacote(caminhos):
    """Rótulo de cada anexo dentro do pacote, que sai do computador: o do projeto, pelo caminho relativo à raiz; o de
    fora do projeto, só pelo nome do arquivo (o caminho da pasta em que ele está não vai para o modelo). Se o nome
    coincide com outro rótulo do mesmo pacote, entram na frente as pastas de cima, uma a uma, só até os rótulos se
    distinguirem; se as pastas acabarem e ainda coincidir, um número. O rótulo `CLAUDE.md` conta como já usado: é o
    do anexo de regras, que todo pacote leva."""
    caminhos = list(dict.fromkeys(caminhos))
    rot, fora = {}, []
    for p in caminhos:
        try:
            rot[p] = p.relative_to(RAIZ).as_posix()
        except ValueError:
            fora.append(p)
    usados = {r.lower() for r in rot.values()} | {"claude.md"}
    niveis = {p: 1 for p in fora}  # quantas partes do fim do caminho entram no rótulo (1: só o nome do arquivo)

    def cauda(p):
        return "/".join(p.parts[-niveis[p]:])

    while True:
        caudas = [cauda(p).lower() for p in fora]
        # a âncora do caminho (C:\, \\servidor\pasta) nunca entra no rótulo
        sobem = [p for p, c in zip(fora, caudas) if (caudas.count(c) > 1 or c in usados) and niveis[p] < len(p.parts) - 1]
        if not sobem:
            break
        for p in sobem:
            niveis[p] += 1
    for p in fora:
        r = cauda(p)
        base, n = r, 1
        while r.lower() in usados:
            n += 1
            r = f"{base} ({n})"
        usados.add(r.lower())
        rot[p] = r
    return rot


def ler_texto(p):
    for cod in ("utf-8-sig", "cp1252"):
        try:
            return p.read_text(encoding=cod)
        except UnicodeDecodeError:
            continue
    falhar(f"não consegui ler o texto de {rotulo(p)}")


def anexo(p, papel, nome):
    """O anexo em texto, entre o cabeçalho e o fim, e a descrição dele para o resumo."""
    t = ler_texto(p)
    return f"\n===== ANEXO ({papel}): {nome} =====\n{t}\n===== FIM DO ANEXO: {nome} =====\n", f"texto {len(t)} caracteres"


def instrucoes():
    """O adaptador + o corpo de .claude/agents/revisor.md, sem o frontmatter."""
    corpo = (RAIZ / ".claude" / "agents" / "revisor.md").read_text(encoding="utf-8-sig")
    corpo = re.sub(r"\A---\n.*?\n---\n", "", corpo, flags=re.S).strip()
    return ADAPTADOR + corpo


def montar(pedido, fontes):
    """O pacote em texto e o resumo dos anexos [(papel, rótulo, descrição)], para as linhas de log (stderr, que fica
    neste computador: ali o anexo de fora do projeto mostra também de onde veio)."""
    p_pedido = caminho(pedido)
    p_fontes = list(dict.fromkeys(caminho(f) for f in fontes))
    nomes = rotulos_do_pacote([p_pedido, *p_fontes])
    regras = (RAIZ / "CLAUDE.md").read_text(encoding="utf-8-sig")
    blocos = [instrucoes(), "\n\n=== MENSAGEM ===\n", ABERTURA,
              "\n===== ANEXO (regras): CLAUDE.md =====\n", regras, "\n===== FIM DO ANEXO: CLAUDE.md =====\n"]
    resumo = []

    def origem(p):
        return "" if nomes[p] == rotulo(p) else f"; de {p}"

    texto, desc = anexo(p_pedido, "PEDIDO DE REVISÃO", nomes[p_pedido])
    blocos.append(texto)
    resumo.append(("PEDIDO DE REVISÃO", nomes[p_pedido], desc + origem(p_pedido)))
    claude_md = (RAIZ / "CLAUDE.md").resolve()
    for p in p_fontes:
        if p == claude_md:
            # O CLAUDE.md já vai inteiro no anexo de regras: não vai de novo.
            blocos.append("\n===== ANEXO (arquivo do alvo): CLAUDE.md — é o mesmo arquivo do anexo de regras acima, "
                          "que não se repete =====\n")
            resumo.append(("arquivo do alvo", "CLAUDE.md", "já no anexo de regras"))
            continue
        texto, desc = anexo(p, "arquivo do alvo", nomes[p])
        blocos.append(texto)
        resumo.append(("arquivo do alvo", nomes[p], desc + origem(p)))
    return "".join(blocos), resumo


def nome_invalido_no_windows(destino):
    """Devolve o primeiro caractere do caminho que o Windows não aceita em nome de arquivo (< > : " | ? * ou caractere
    de controle), ou None. Os dois-pontos da letra da unidade (C:) e o prefixo \\\\?\\ não contam. Com `10:30` no nome,
    o Windows grava num fluxo alternativo do NTFS, e o arquivo esperado não aparece; com `?`, a gravação falha."""
    s = str(destino)
    for prefixo in ("\\\\?\\", "//?/", "\\\\.\\", "//./"):
        if s.startswith(prefixo):
            s = s[len(prefixo):]
            break
    if re.match(r"[A-Za-z]:", s):
        s = s[2:]
    m = INVALIDOS_NO_WINDOWS.search(s)
    return m.group(0) if m else None


def dentro_do_projeto(destino):
    """True se o caminho cai dentro da pasta do projeto."""
    alvo = os.path.normcase(str(pathlib.Path(destino).resolve()))
    raiz = os.path.normcase(str(RAIZ.resolve()))
    return alvo == raiz or alvo.startswith(raiz.rstrip("\\/") + os.sep)


def conferir_saida(destino):
    """Recusas do --saida, todas antes de qualquer envio (código 2)."""
    ruim = nome_invalido_no_windows(destino)
    if ruim:
        falhar(f"--saida tem caractere que o Windows não aceita em nome de arquivo ({ruim!r}, em {destino}): use um nome "
               'sem < > : " | ? * (data e hora no formato AAAA-MM-DD-HHMMSS, sem dois-pontos)')
    if dentro_do_projeto(destino):
        falhar(f"--saida não grava dentro do projeto ({destino}): o relatório bruto fica fora dele, no scratchpad da "
               "sessão ou na pasta de trabalho do conserto")
    if pathlib.Path(destino).exists():
        falhar(f"--saida não grava por cima de arquivo que já existe ({destino}): indique um arquivo novo")
    if not pathlib.Path(destino).resolve().parent.is_dir():
        falhar(f"--saida aponta para uma pasta que não existe ({destino}): crie a pasta antes ou indique outro arquivo")


class Saida:
    """O arquivo do --saida. `reservar` cria o arquivo com criação exclusiva ("x"), logo antes do envio, e o deixa
    aberto; `gravar` escreve nesse mesmo arquivo aberto e o fecha. Assim o script só grava em arquivo que ele mesmo
    criou: o que outro processo criar entre a conferência e a reserva faz a reserva falhar (código 2, antes do envio), e
    depois da reserva o nome já está ocupado. `desistir` fecha e apaga o arquivo reservado que não recebeu o texto
    (envio que falhou, gravação que falhou): não fica arquivo vazio, salvo se o processo for morto à força. Só apaga
    o arquivo que reservou: a identidade dele (volume e número do arquivo) é guardada na reserva e conferida na hora
    de apagar (apagar_o_reservado); se o nome já for de outro arquivo, esse outro fica, e o script avisa."""

    def __init__(self, destino):
        self.destino, self.arq, self.gravado, self.ident = destino, None, False, None

    def reservar(self):
        try:
            self.arq = open(self.destino, "x", encoding="utf-8")
        except FileExistsError:
            falhar(f"--saida não grava por cima de arquivo que já existe ({self.destino}): o arquivo foi criado depois "
                   "da conferência, por outro processo; nada foi enviado. Indique um arquivo novo")
        except OSError as e:
            falhar(f"não consegui criar o arquivo do --saida ({self.destino}): {e}; nada foi enviado")
        try:
            self.ident = identidade(os.fstat(self.arq.fileno()))
        except (OSError, ValueError):
            self.ident = None  # sem identidade, `desistir` não apaga: avisa que o arquivo ficou

    def gravar(self, texto):
        self.arq.write(texto)
        self.arq.close()
        self.gravado = True

    def desistir(self):
        if self.arq is None or self.gravado:
            return
        arq, self.arq = self.arq, None
        try:
            arq.close()
        except OSError:
            pass
        motivo = apagar_o_reservado(self.destino, self.ident)
        if motivo:
            print(f"[{PREFIXO}] AVISO: o arquivo do --saida não foi apagado ({self.destino}): {motivo}", file=sys.stderr)


def identidade(st):
    """Identidade de um arquivo, tirada do resultado de os.fstat/os.lstat: (volume, número do arquivo). None se o
    sistema não a informa (número zero)."""
    return (st.st_dev, st.st_ino) if st.st_ino else None


def apagar_o_reservado(destino, ident):
    """Apaga o arquivo de nome `destino` só se ele ainda for o arquivo reservado, de identidade `ident`. Devolve None se
    apagou, ou o motivo de não ter apagado (o arquivo fica como está).

    Entre o fechamento da reserva e a remoção, o nome pode passar a ser de outro arquivo (alguém apaga a reserva
    fechada e cria outro arquivo com o mesmo nome): esse outro não é deste script e não pode ser apagado. No Windows, o
    arquivo é aberto pelo nome com direito de apagar, a identidade é conferida nesse handle e a remoção é feita pelo
    mesmo handle: o arquivo apagado é o conferido, mesmo que o nome mude de dono no meio. Fora do Windows não há remoção
    pelo descritor: a identidade é conferida pelo nome, logo antes de apagar pelo nome."""
    outro = ("o nome já não é o do arquivo que este script reservou (outro processo pôs outro arquivo no lugar); "
             "o arquivo que está lá não foi apagado")
    if ident is None:
        return "o sistema não informou a identidade do arquivo reservado, e sem ela não dá para conferir que é o mesmo"
    if sys.platform != "win32":
        try:
            if identidade(os.lstat(destino)) != ident:
                return outro
            os.unlink(destino)
        except FileNotFoundError:
            return None  # já não existe: não há o que apagar
        except OSError as e:
            return f"ficou em disco, vazio ou incompleto: {e}"
        return None
    import ctypes
    import msvcrt
    from ctypes import wintypes
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateFileW.restype = wintypes.HANDLE
    k.CreateFileW.argtypes = (wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID, wintypes.DWORD,
                              wintypes.DWORD, wintypes.HANDLE)
    k.SetFileInformationByHandle.restype = wintypes.BOOL
    k.SetFileInformationByHandle.argtypes = (wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID, wintypes.DWORD)
    k.CloseHandle.argtypes = (wintypes.HANDLE,)
    # DELETE | FILE_READ_ATTRIBUTES; compartilhamento total; OPEN_EXISTING; FILE_FLAG_OPEN_REPARSE_POINT (não segue link)
    h = k.CreateFileW(str(destino), 0x00010000 | 0x0080, 0x7, None, 3, 0x00200000, None)
    if h is None or h == wintypes.HANDLE(-1).value:
        erro = ctypes.get_last_error()
        if erro in (2, 3):  # ERROR_FILE_NOT_FOUND, ERROR_PATH_NOT_FOUND: já não existe
            return None
        return f"ficou em disco, vazio ou incompleto: {ctypes.WinError(erro)}"
    try:
        fd = msvcrt.open_osfhandle(h, os.O_RDONLY)
    except OSError as e:
        k.CloseHandle(h)
        return f"ficou em disco, vazio ou incompleto: {e}"
    try:
        if identidade(os.fstat(fd)) != ident:
            return outro
        apagar = ctypes.c_ubyte(1)  # FILE_DISPOSITION_INFO.DeleteFile = TRUE
        if not k.SetFileInformationByHandle(h, 4, ctypes.byref(apagar), 1):  # 4: FileDispositionInfo
            return f"ficou em disco, vazio ou incompleto: {ctypes.WinError(ctypes.get_last_error())}"
        return None
    except OSError as e:
        return f"ficou em disco, vazio ou incompleto: {e}"
    finally:
        os.close(fd)  # fecha também o handle; é aqui que o arquivo marcado para apagar some


def entregar(relatorio, saida):
    """Grava o relatório no --saida (se houver) e o imprime na saída padrão. O relatório é impresso mesmo que a gravação
    falhe (erro de disco, ou caractere que o UTF-8 não grava): nesse caso o script sai com 5, depois de imprimir, e o
    arquivo reservado é apagado. O caractere que a saída padrão também não aceita sai trocado por `?`."""
    erro = None
    if saida:
        try:
            saida.gravar(relatorio + "\n")
        except (OSError, ValueError) as e:  # ValueError: UnicodeEncodeError (substituto isolado vindo do JSON do agy)
            erro = e
            saida.desistir()
    try:
        print(relatorio)
    except UnicodeEncodeError:
        print(relatorio.encode("utf-8", "replace").decode("utf-8"))
        print(f"[{PREFIXO}] AVISO: o relatório trazia caractere que o UTF-8 não grava; na saída padrão ele foi trocado "
              "por `?`", file=sys.stderr)
    if erro:
        sys.stdout.flush()
        falhar(f"o relatório está acima, na saída padrão, mas NÃO foi gravado no --saida ({saida.destino}): {erro}", 5)


def entregar_simulacao(envio, saida, destino_do_conteudo):
    """Com --simular: grava no --saida (criação exclusiva) o texto que seria enviado e imprime a linha da simulação.
    Se a gravação falhar, sai com 2, sem a linha da simulação: o código 5 fica só para o relatório que saiu na saída
    padrão e não foi gravado (é o que as pontes entendem por 5)."""
    if saida:
        saida.reservar()
        try:
            saida.gravar(envio)
        except (OSError, ValueError) as e:
            saida.desistir()
            falhar(f"a simulação não pôde ser gravada no --saida ({saida.destino}): {e}; nada foi enviado {destino_do_conteudo}", 2)
        print(f"[{PREFIXO}] simulação gravada em {saida.destino}", file=sys.stderr)
    print(f"SIMULAÇÃO: nada foi enviado {destino_do_conteudo}.")


def decodificar(b):
    """No Windows o agy e o Codex podem escrever na página de código ANSI (cp1252); em outros sistemas, UTF-8."""
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        return b.decode("cp1252", "replace")
