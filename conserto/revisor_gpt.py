"""Revisor GPT: terceiro revisor do conserto (CLAUDE.md, "Conserto"), pelo Codex CLI.

Uso (na raiz do projeto):
    python conserto/revisor_gpt.py "<pedido.md>" --fontes <arquivos do alvo...> --saida "<arquivo novo, fora do projeto>"
    python conserto/revisor_gpt.py "<pedido.md>" --fontes ... --simular --saida "<arquivo novo>"   # não envia nada

Leva o pacote ao GPT pelo Codex CLI (`codex exec`), logado na conta ChatGPT do usuário, sem chave de API. Modelo e
esforço de raciocínio fixos, como no projeto modelo: gpt-6.2-astra no médio (medium). Não há opção nem variável de
ambiente que os troque.

O pacote é o mesmo do revisor_gemini.py (ponte.py: instruções do .claude/agents/revisor.md, o CLAUDE.md inteiro, o
pedido e os arquivos do alvo), com uma ordem final para o Codex, e vai inteiro pela entrada padrão do Codex, que roda
numa pasta temporária vazia, em sandbox só de leitura e sem guardar a sessão em disco (--ephemeral). A sandbox só de
leitura impede gravar, não ler: o que impede o GPT de abrir outros arquivos do computador é a instrução do pacote (usar
só os anexos, não rodar comandos), e não o comando. Por isso o anexo de fora do projeto vai identificado só pelo nome do
arquivo, sem o caminho da pasta (ponte.rotulos_do_pacote).

Tamanho: o Codex recusa entrada com mais de 1.048.576 caracteres (ele conta os caracteres do pacote como este script o
envia). O script mede o pacote antes do envio e, se passar, sai com 2, dizendo o tamanho e o limite, sem chamar o
Codex; com --simular, só avisa.

--saida <arquivo> grava o relatório (com --simular, o pacote que seria enviado). As recusas, a criação exclusiva e a
limpeza do --saida estão no ponte.py.

Códigos de saída: 0, relatório devolvido (ou simulação feita); 2, erro de uso, arquivo não encontrado ou recusado,
pacote acima do limite do Codex, Codex não encontrado ou, com --simular, pacote que não pôde ser gravado no --saida;
3, falha do Codex (sem login, cota, erro, tempo esgotado, Codex que não inicia, cabeçalho sem o modelo e o esforço fixos
ou que não pôde ser delimitado); 4, o Codex terminou sem relatório; 5, o relatório foi devolvido na saída padrão, mas
não pôde ser gravado no --saida (o 5 nunca sai com --simular).

O Codex repete o pacote no stderr, entre o cabeçalho dele e a resposta. O script acha esse eco pela posição (da
primeira linha igual à primeira linha do pacote até a última linha igual à última linha do pacote; função `eco`) e só
lê o que fica fora dele: o modelo e o esforço, antes do eco (sem o eco, o cabeçalho não é reconhecido e o relatório é
descartado, código 3); a contagem de tokens, depois do eco e da resposta (sem isso, `?`); e, na falha do Codex, a
mensagem de erro, que sai sem o trecho do eco. Se o eco não puder ser delimitado na falha, saem as linhas iguais a
linhas do pacote, e a mensagem avisa que pode ter perdido linha do erro.

SIGILO: o conteúdo sai deste computador para a OpenAI.
"""
import argparse
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True  # o import abaixo não grava __pycache__ no projeto
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ponte as pt  # noqa: E402  (montagem do pacote, recusas e --saida ficam num só lugar)

MODELO = "gpt-6.2-astra"  # GPT-6.2 Astra: o mesmo modelo fixo do projeto modelo
ESFORCO = "medium"        # esforço de raciocínio "médio": o mesmo do projeto modelo
LIMITE_ENTRADA = 1048576  # caracteres que o Codex aceita na entrada ("Input exceeds the maximum length of 1048576 characters")
PREFIXO = pt.PREFIXO = "revisor-gpt"
pt.DESTINO = "à OpenAI"


def codex_cli():
    """Caminho do Codex CLI (no Windows, o codex.cmd que o npm instala)."""
    return shutil.which("codex")


def comando_codex(c, pasta, arq_resposta):
    """Linha de comando do Codex: o pacote vem pela entrada padrão (`-`); nada do pacote entra nos argumentos."""
    return [c, "exec", "-m", MODELO, "-c", f"model_reasoning_effort={ESFORCO}", "-s", "read-only",
            "--skip-git-repo-check", "--ephemeral", "--color", "never", "-C", str(pasta), "-o", str(arq_resposta), "-"]


def pacote(texto):
    """O pacote em texto (instruções + anexos), com a ordem final para o Codex."""
    return (texto + "\n\n=== ORDEM ===\nSiga as instruções do início deste texto, usando só os anexos acima. Não edite, "
            "crie nem apague arquivos e não rode comandos. " + pt.FINAL + "\n")


def tamanho(texto):
    """Caracteres do pacote, na conta do Codex: em unidades UTF-16, que só passa da contagem de caracteres (para mais)
    se houver caractere fora do plano básico."""
    return len(texto.encode("utf-16-le")) // 2


def eco(err, texto):
    """Onde está, no stderr do Codex, o pacote que ele repete: (início, fim), em caracteres. O início é o começo da
    primeira linha igual à primeira linha do pacote; o fim, o fim da última linha igual à última linha do pacote, do
    início em diante (linhas comparadas sem os espaços das pontas; linha em branco não conta). O que falta vem como -1.
    Antes do início não há nada do pacote, e depois do fim também não: é o que deixa ler o cabeçalho e o rodapé sem
    confundir com eles uma linha de anexo."""
    linhas = [l.strip() for l in texto.splitlines() if l.strip()]
    inicio = fim = -1
    if not linhas:
        return inicio, fim
    pos = 0
    for l in err.splitlines(keepends=True):
        s = l.strip()
        if inicio < 0 and s == linhas[0]:
            inicio = pos
        if inicio >= 0 and s == linhas[-1]:
            fim = pos + len(l)
        pos += len(l)
    return inicio, fim


def cabecalho(err, texto=""):
    """Modelo e esforço que o próprio Codex informa ter usado (linhas `model:` e `reasoning effort:` do cabeçalho).

    O cabeçalho é só o que vem antes do pacote, que o Codex repete no stderr: vai até o começo do eco do pacote (função
    `eco`) ou até a linha `user`, o que vier primeiro. Sem o eco do pacote, não há cabeçalho reconhecido (devolve None,
    None), mesmo que haja uma linha `user`: ela pode ser de dentro de um anexo, num eco que perdeu o começo, e o
    stderr inteiro não é vasculhado, porque um anexo pode trazer uma linha `model:`. Só quando o pacote não é
    informado (`texto` vazio) a linha `user` basta."""
    i = ("\n" + err).find("\nuser\n")  # a linha `user`, também na primeira linha do stderr
    if texto.strip():
        inicio, _ = eco(err, texto)
        if inicio < 0:
            return None, None
        i = inicio if i < 0 else min(i, inicio)
    if i < 0:
        return None, None
    topo = err[:i]
    m = re.search(r"^model:\s*(\S+)", topo, flags=re.M)
    e = re.search(r"^reasoning effort:\s*(\S+)", topo, flags=re.M)
    return (m.group(1) if m else None), (e.group(1) if e else None)


AVISO_ECO = ("(AVISO do script: o pacote repetido pelo Codex não pôde ser delimitado nesta saída; foram tiradas as linhas "
             "iguais a linhas do pacote, e a mensagem de erro acima pode ter perdido alguma linha)")


def sem_eco(saida_do_codex, texto):
    """A saída do Codex sem o pacote que ele repete (ele ecoa a entrada no stderr): a mensagem de erro que este script
    repassa não leva trecho do pacote.

    O eco sai pela posição (função `eco`): o que vem antes e depois dele fica como veio, e a mensagem de erro do
    Codex, que vem depois, não se perde por ser igual a uma linha de anexo. Se o eco não pode ser delimitado (falta o
    começo ou o fim dele), saem todas as linhas iguais a linhas do pacote (comparadas sem os espaços das pontas) e, se
    alguma saiu, o texto termina com AVISO_ECO, porque a linha tirada pode ser a do erro."""
    inicio, fim = eco(saida_do_codex, texto)
    if inicio >= 0 and fim >= 0:
        resto = saida_do_codex[:inicio] + "\n" + saida_do_codex[fim:]
        aviso = ""
    else:
        do_pacote = {l.strip() for l in texto.splitlines() if l.strip()}
        linhas = saida_do_codex.splitlines()
        ficam = [l for l in linhas if l.strip() not in do_pacote]
        resto = "\n".join(ficam)
        aviso = "\n" + AVISO_ECO if len(ficam) < len(linhas) else ""
    return re.sub(r"\n{3,}", "\n\n", resto.rstrip("\n")) + aviso  # as linhas em branco seguidas viram uma só


def tokens_usados(err, texto="", relatorio=""):
    """Contagem do rodapé do Codex: a última ocorrência de `tokens used` no que vem depois do pacote repetido (função
    `eco`) e, se a resposta do modelo também estiver repetida ali, depois dela. Uma contagem escrita num anexo ou no
    relatório não é a do Codex. Sem o fim do eco, não há rodapé reconhecido: devolve `?`. Só quando o pacote não é
    informado (`texto` vazio) vale o stderr inteiro."""
    rodape = err
    if texto.strip():
        _, fim = eco(err, texto)
        if fim < 0:
            return "?"
        rodape = err[fim:]
    if relatorio.strip():
        i = rodape.rfind(relatorio.strip())
        if i >= 0:
            rodape = rodape[i + len(relatorio.strip()):]
    achados = re.findall(r"tokens used\s*\n\s*([\d.,]+)", rodape)
    return achados[-1] if achados else "?"


def cauda(msg, n=1500):
    """Os últimos `n` caracteres da mensagem de erro; o aviso de que o eco não foi delimitado (AVISO_ECO) nunca é
    cortado."""
    if msg.endswith(AVISO_ECO):
        return msg[:-len(AVISO_ECO)][-n:] + AVISO_ECO
    return msg[-n:]


def revisar(texto):
    c = codex_cli()
    if not c:
        pt.falhar("Codex CLI (codex) não encontrado. Instale com `npm install -g @openai/codex` e entre uma vez com a "
                  "conta ChatGPT rodando `codex login` no terminal.")
    pasta = pathlib.Path(tempfile.mkdtemp(prefix="revisor_gpt_"))
    trabalho = pasta / "vazia"
    trabalho.mkdir()
    resp = pasta / "resposta.md"
    try:
        try:
            r = subprocess.run(comando_codex(c, trabalho, resp), input=texto.encode("utf-8"), capture_output=True,
                               cwd=trabalho, timeout=1800)
        except subprocess.TimeoutExpired:
            pt.falhar("o Codex CLI não respondeu em 30 minutos", 3)
        except OSError as e:
            pt.falhar(f"não consegui iniciar o Codex CLI ({c}): {e}", 3)
        err = pt.decodificar(r.stderr).replace("\r\n", "\n")
        relatorio = resp.read_text(encoding="utf-8-sig").strip() if resp.is_file() else ""
    finally:
        shutil.rmtree(pasta, ignore_errors=True)
    if r.returncode != 0:
        # O Codex repete o pacote no stderr e põe a mensagem de erro no fim: o eco sai antes de a mensagem ser repassada.
        msg = (cauda(sem_eco(err, texto).strip())
               or cauda(sem_eco(pt.decodificar(r.stdout).replace("\r\n", "\n"), texto).strip())
               or "(o Codex não deu mensagem de erro)")
        if re.search(r"auth|log(?:ged)? ?in|credential|sign in|401", msg, flags=re.I):
            msg += "\nDICA: entre uma vez com a conta ChatGPT rodando `codex login` no terminal."
        pt.falhar(f"o Codex CLI falhou (código {r.returncode}): {msg}", 3)
    modelo, esforco = cabecalho(err, texto)
    if modelo != MODELO or esforco != ESFORCO:
        nao_delimitado = (" (o cabeçalho do Codex não pôde ser delimitado: o pacote repetido não foi achado na saída de "
                          "erro dele)" if eco(err, texto)[0] < 0 else "")
        pt.falhar(f"o Codex informou modelo {modelo or '?'} e esforço {esforco or '?'}, e não {MODELO} no {ESFORCO}"
                  f"{nao_delimitado}: o relatório foi descartado", 3)
    if not relatorio:
        pt.falhar("o Codex terminou sem devolver relatório", 4)
    print(f"[{PREFIXO}] respondeu {modelo}, esforço {esforco}; tokens usados: {tokens_usados(err, texto, relatorio)}",
          file=sys.stderr)
    return relatorio


def main():
    ap = argparse.ArgumentParser(description="Terceiro revisor do conserto, no GPT, pelo Codex CLI.")
    ap.add_argument("pedido", help="o pedido de revisão (.md)")
    ap.add_argument("--fontes", nargs="*", default=[], help="arquivos do alvo (código, testes, agentes, esquema, diff)")
    ap.add_argument("--saida", help="grava o relatório (ou, com --simular, o pacote que seria enviado) neste arquivo, "
                                    "novo e fora do projeto")
    ap.add_argument("--simular", action="store_true", help="não chama o Codex; grava o pacote que seria enviado")
    args = ap.parse_args()
    if args.saida:
        pt.conferir_saida(args.saida)

    saida = pt.Saida(args.saida) if args.saida else None
    try:
        return executar(args, saida)
    finally:
        if saida:
            saida.desistir()  # não deixa o arquivo reservado, vazio, quando o envio ou a gravação falham


def executar(args, saida):
    corpo, resumo = pt.montar(args.pedido, args.fontes)
    texto = pacote(corpo)
    medida = tamanho(texto)
    print(f"[{PREFIXO}] via codex; modelo {MODELO}; esforço {ESFORCO}; {len(resumo)} anexo(s); "
          f"pacote em texto de {len(texto.encode('utf-8')) / 1048576:.1f} MB ({medida} caracteres; o Codex aceita até "
          f"{LIMITE_ENTRADA})", file=sys.stderr)
    for papel, nome, desc in resumo:
        print(f"[{PREFIXO}]   {papel}: {nome} ({desc})", file=sys.stderr)
    grande = (f"o pacote tem {medida} caracteres e o Codex só aceita {LIMITE_ENTRADA} (passa em {medida - LIMITE_ENTRADA})"
              if medida > LIMITE_ENTRADA else "")
    if args.simular:
        if grande:
            print(f"[{PREFIXO}] AVISO: {grande}; o envio de verdade seria recusado (código 2)", file=sys.stderr)
        return pt.entregar_simulacao(texto, saida, pt.DESTINO)
    if grande:
        pt.falhar(f"{grande}: nada foi enviado. Tire anexos (o tamanho de cada um está nas linhas acima) ou divida o "
                  "pedido em mais de uma chamada")
    if saida:
        saida.reservar()
    pt.entregar(revisar(texto), saida)


if __name__ == "__main__":
    sys.exit(main())
