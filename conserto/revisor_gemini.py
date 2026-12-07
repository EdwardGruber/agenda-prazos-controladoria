"""Revisor Gemini: segundo revisor do conserto (CLAUDE.md, "Conserto"), pelo Antigravity CLI (agy).

Uso (na raiz do projeto):
    python conserto/revisor_gemini.py "<pedido.md>" --fontes <arquivos do alvo...> --saida "<arquivo novo, fora do projeto>"
    python conserto/revisor_gemini.py "<pedido.md>" --fontes ... --simular --saida "<arquivo novo>"   # não envia nada
    python conserto/revisor_gemini.py --listar-modelos                                               # roda `agy models`

Leva o pacote (ponte.py: instruções do .claude/agents/revisor.md, o CLAUDE.md inteiro, o pedido e os arquivos do alvo)
ao Gemini pelo agy (em %LOCALAPPDATA%\\agy\\bin), logado com a conta Google da assinatura (o mesmo login do app
Antigravity), sem chave de API. O Gemini CLI antigo não serve: o Google o desativou para contas individuais.

Modelo fixo, como no projeto modelo: gemini-4-neon-high (Gemini 4 Neon High). Não há opção nem variável de ambiente que
o troque (a variável GEMINI_MODELO não é lida). A linha "via cli; modelo ..." mostra o modelo pedido ao agy; o script
não descarta relatório pelo modelo usado: se a resposta do agy trouxer o campo "model", ele é mostrado (com AVISO, se
for outro que não o pedido) e, se não trouxer, o script diz que o agy não informou o modelo e lista os campos da
resposta.

O pacote vai num arquivo, numa pasta temporária que é também a pasta de trabalho do agy (e a única que ele recebe, com
--add-dir): o agy roda em modo plan (sem editar nada) e não recebe a pasta do projeto, só o pacote. A pasta é apagada
quando o agy termina.

--saida <arquivo> grava o relatório (com --simular, o pacote que seria enviado). As recusas, a criação exclusiva e a
limpeza do --saida estão no ponte.py.

Códigos de saída: 0, relatório devolvido (ou simulação feita); 2, erro de uso, arquivo não encontrado ou recusado, agy
não encontrado ou, com --simular, pacote que não pôde ser gravado no --saida; 3, falha do agy (sem login, cota, erro,
resposta sem relatório, tempo esgotado, agy que não inicia); 5, o relatório foi devolvido na saída padrão, mas não pôde
ser gravado no --saida (o 5 nunca sai com --simular). Com --listar-modelos, o código é o do próprio `agy models` (ou 3,
se o agy não inicia).

SIGILO: o conteúdo sai deste computador para o Google.
"""
import argparse
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True  # o import abaixo não grava __pycache__ no projeto
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ponte as pt  # noqa: E402  (montagem do pacote, recusas e --saida ficam num só lugar)

MODELO = "gemini-4-neon-high"  # Gemini 4 Neon High: o mesmo modelo fixo do projeto modelo
PREFIXO = pt.PREFIXO = "revisor-gemini"
pt.DESTINO = "ao Google"
ARQUIVO_DO_PACOTE = "pacote_revisao.md"


def agy_cli():
    """Caminho do Antigravity CLI (agy), que usa o login da conta Google do Antigravity (assinatura Pro/Ultra)."""
    g = shutil.which("agy")
    if not g and sys.platform == "win32":
        p = pathlib.Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"
        g = str(p) if p.is_file() else None
    return g


def comando_agy(g, prompt, pasta):
    """Linha de comando do agy: modo plan, resposta em JSON, só a pasta do pacote e o modelo fixo."""
    return [g, "-p", prompt, "--output-format", "json", "--mode", "plan", "--add-dir", str(pasta), "--model", MODELO]


def revisar(texto):
    g = agy_cli()
    if not g:
        pt.falhar("Antigravity CLI (agy) não encontrado. Instale pelo script oficial (irm https://antigravity.google/cli/"
                  "install.ps1 | iex) e entre uma vez com a conta Google rodando `agy` no terminal.")
    pasta = pathlib.Path(tempfile.mkdtemp(prefix="revisor_gemini_"))
    arq = pasta / ARQUIVO_DO_PACOTE
    arq.write_text(texto, encoding="utf-8")
    prompt = (f"Leia INTEGRALMENTE, até a última linha, o arquivo {arq}: ele traz as suas instruções de revisor e os "
              "anexos. Siga as instruções desse arquivo. Não edite, crie nem apague arquivos e não rode comandos. "
              + pt.FINAL)
    print(f"[{PREFIXO}] via Antigravity CLI; pacote em {arq}", file=sys.stderr)
    try:
        r = subprocess.run(comando_agy(g, prompt, pasta), capture_output=True, cwd=pasta, timeout=1800)
    except subprocess.TimeoutExpired:
        pt.falhar("o Antigravity CLI não respondeu em 30 minutos", 3)
    except OSError as e:
        pt.falhar(f"não consegui iniciar o Antigravity CLI ({g}): {e}", 3)
    finally:
        shutil.rmtree(pasta, ignore_errors=True)
    saida, err = pt.decodificar(r.stdout).strip(), pt.decodificar(r.stderr).strip()
    try:
        j = json.loads(saida[saida.index("{"):]) if "{" in saida else {}
    except ValueError:
        j = {}
    if r.returncode != 0 or j.get("status") != "SUCCESS" or not j.get("response"):
        erro = j.get("error")
        msg = (erro.get("message") if isinstance(erro, dict) else erro) or err[-1500:] or saida[-1500:]
        if re.search(r"auth|log(?:ged)? ?in|credential|sign in", msg or "", flags=re.I):
            msg += "\nDICA: entre uma vez com a conta Google rodando `agy` no terminal (ou abrindo o app Antigravity)."
        pt.falhar(f"o Antigravity CLI falhou (código {r.returncode}, status {j.get('status', '?')}): {msg}", 3)
    if err:
        print(f"[{PREFIXO}] avisos do agy: {err[-500:]}", file=sys.stderr)
    # O script não descarta relatório pelo modelo: não foi medido se (nem como) o agy informa o modelo que usou.
    usado = j.get("model")
    if isinstance(usado, str) and usado:
        print(f"[{PREFIXO}] modelo informado pelo agy: {usado}" +
              ("" if usado == MODELO else f" (AVISO: o modelo pedido foi {MODELO})"), file=sys.stderr)
    else:
        print(f"[{PREFIXO}] o agy não informou o modelo usado (campos da resposta: {', '.join(sorted(map(str, j)))}); "
              f"o modelo pedido foi {MODELO}", file=sys.stderr)
    u = j.get("usage") or {}
    print(f"[{PREFIXO}] tokens: entrada {u.get('input_tokens', '?')}, saída {u.get('output_tokens', '?')}, "
          f"raciocínio {u.get('thinking_tokens', 0)}; {j.get('num_turns', '?')} turno(s), {j.get('duration_seconds', 0):.0f}s",
          file=sys.stderr)
    return j["response"].strip()


def main():
    ap = argparse.ArgumentParser(description="Segundo revisor do conserto, no Gemini, pelo Antigravity CLI (agy).")
    ap.add_argument("pedido", nargs="?", help="o pedido de revisão (.md)")
    ap.add_argument("--fontes", nargs="*", default=[], help="arquivos do alvo (código, testes, agentes, esquema, diff)")
    ap.add_argument("--saida", help="grava o relatório (ou, com --simular, o pacote que seria enviado) neste arquivo, "
                                    "novo e fora do projeto")
    ap.add_argument("--simular", action="store_true", help="não chama o agy; grava o pacote que seria enviado")
    ap.add_argument("--listar-modelos", action="store_true", help="roda `agy models`")
    args = ap.parse_args()
    if args.listar_modelos:
        g = agy_cli() or pt.falhar("Antigravity CLI (agy) não encontrado")
        try:
            return subprocess.run([g, "models"], cwd=pt.RAIZ).returncode
        except OSError as e:
            pt.falhar(f"não consegui iniciar o Antigravity CLI ({g}): {e}", 3)
    if not args.pedido:
        ap.error("informe o pedido de revisão")
    if args.saida:
        pt.conferir_saida(args.saida)

    saida = pt.Saida(args.saida) if args.saida else None
    try:
        return executar(args, saida)
    finally:
        if saida:
            saida.desistir()  # não deixa o arquivo reservado, vazio, quando o envio ou a gravação falham


def executar(args, saida):
    texto, resumo = pt.montar(args.pedido, args.fontes)
    print(f"[{PREFIXO}] via cli; modelo {MODELO}; {len(resumo)} anexo(s); pacote em texto de "
          f"{len(texto.encode('utf-8')) / 1048576:.1f} MB", file=sys.stderr)
    for papel, nome, desc in resumo:
        print(f"[{PREFIXO}]   {papel}: {nome} ({desc})", file=sys.stderr)
    if args.simular:
        return pt.entregar_simulacao(texto, saida, pt.DESTINO)
    if saida:
        saida.reservar()
    pt.entregar(revisar(texto), saida)


if __name__ == "__main__":
    sys.exit(main())
