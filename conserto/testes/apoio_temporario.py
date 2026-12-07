"""Pasta temporária da suíte: a regra única de onde os testes criam arquivos (trazida do projeto modelo).

Regra: tudo o que um teste cria por `tempfile` (projeto de mentira, pasta de trabalho, arquivo provisório), no próprio
processo ou num script que ele roda, cai dentro de UMA pasta da suíte, criada fora do projeto; se não há onde criá-la,
a suíte não roda.

Como: todo arquivo `test_*.py` desta pasta importa este módulo antes de qualquer outra coisa do projeto. Na carga, ele
  1. escolhe a base só pelo caminho, sem deixar o Python sondar nada (`tempfile.gettempdir()` escolhe gravando e
     apagando um arquivo de prova em cada candidata: com a variável TEMP apontada para dentro do projeto, a própria
     pergunta gravaria nele): a primeira candidata, entre as variáveis TMPDIR, TEMP e TMP e as pastas temporárias
     padrão do sistema, que é caminho absoluto, é pasta que existe e fica, resolvida, fora da raiz do projeto, e em que
     se consegue criar a pasta da suíte; caminho relativo (`.`, que dependeria da pasta corrente) é recusado, e a pasta
     corrente não entra como último recurso;
  2. cria nela a pasta da suíte (`testes_agenda_conserto_*`), apagada ao fim do processo;
  3. fixa `tempfile.tempdir` nessa pasta (daí em diante, `TemporaryDirectory()`, `mkdtemp()` e `mkstemp()` sem `dir=`
     caem nela, sem sondagem) e aponta para ela as variáveis TMPDIR, TEMP e TMP do processo, que os scripts rodados
     pelos testes (as pontes do Gemini e do GPT, com o `agy` e o `codex` de mentira) herdam.
Sem candidata que sirva, a carga levanta `RuntimeError`, com o motivo de cada candidata: todo arquivo de teste falha
na importação, e nenhum teste roda. O `test_ponte.py` confere que todo `test_*.py` importa este módulo.

Limites: o teste que passar `dir=` de propósito, ou trocar `tempfile.tempdir`, responde pela pasta que escolheu. E a
suíte se roda pelo `discover -s conserto/testes` (ou pelo arquivo direto, `python -B conserto/testes/test_x.py`), que
põem esta pasta no caminho de importação.
"""
import atexit
import os
import pathlib
import shutil
import tempfile

RAIZ_DO_PROJETO = pathlib.Path(__file__).resolve().parents[2]
VARIAVEIS = ("TMPDIR", "TEMP", "TMP")


def candidatas():
    """(origem, caminho) das pastas em que a pasta da suíte pode ser criada, na ordem de preferência."""
    lista = [(f"variável {v}", os.environ[v]) for v in VARIAVEIS if os.environ.get(v)]
    if os.name == "nt":
        padrao = [os.path.expanduser(r"~\AppData\Local\Temp"), os.path.expandvars(r"%SYSTEMROOT%\Temp")]
    else:
        padrao = ["/tmp", "/var/tmp", "/usr/tmp"]
    return lista + [("pasta temporária padrão do sistema", p) for p in padrao]


def dentro_de(pasta, raiz):
    """O caminho resolvido de `pasta` é `raiz` ou fica dentro dela (por link ou junção também)?"""
    r = os.path.normcase(os.path.realpath(raiz))
    p = os.path.normcase(os.path.realpath(pasta))
    return p == r or p.startswith(r.rstrip("\\/") + os.sep)


def criar_pasta_da_suite(lista, raiz):
    """Cria a pasta da suíte na primeira candidata de `lista` que serve e devolve o caminho resolvido dela. Sem
    nenhuma, levanta RuntimeError com o motivo de cada candidata. Nada é criado em candidata recusada pelo caminho."""
    recusadas = []
    for origem, pasta in lista:
        if not os.path.isabs(pasta):
            recusadas.append(f"{origem} ({pasta}): não é caminho absoluto")
        elif not os.path.isdir(pasta):
            recusadas.append(f"{origem} ({pasta}): não é pasta que exista")
        elif dentro_de(pasta, raiz):
            recusadas.append(f"{origem} ({pasta}): fica dentro do projeto")
        else:
            try:
                return os.path.realpath(tempfile.mkdtemp(prefix="testes_agenda_conserto_", dir=pasta))
            except OSError as e:
                recusadas.append(f"{origem} ({pasta}): não foi possível criar pasta nela ({type(e).__name__}: {e})")
    raise RuntimeError("a suíte de testes não roda: não há pasta temporária fora do projeto ("
                       + "; ".join(recusadas) + "). Aponte a variável TEMP para uma pasta que exista, fora do projeto")


PASTA_DA_SUITE = criar_pasta_da_suite(candidatas(), RAIZ_DO_PROJETO)
atexit.register(shutil.rmtree, PASTA_DA_SUITE, ignore_errors=True)
tempfile.tempdir = PASTA_DA_SUITE
for _v in VARIAVEIS:
    os.environ[_v] = PASTA_DA_SUITE
