import apoio_temporario  # noqa: F401  (primeiro: a pasta temporária da suíte fica fora do projeto)
import importlib.util
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import unittest
import unittest.mock

RAIZ = pathlib.Path(__file__).resolve().parents[2]
SCRIPT = RAIZ / "conserto" / "revisor_gpt.py"

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("revisor_gpt", SCRIPT)
gpt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gpt)

# Codex de mentira: confere que o pacote veio pela entrada padrão e grava a resposta no arquivo do -o.
CODEX_FALSO = r'''import os, sys
a = sys.argv[1:]
pacote = sys.stdin.buffer.read().decode("utf-8")
modo = os.environ.get("CODEX_FALSO", "ok")
modelo = "outro-modelo" if modo == "modelo" else a[a.index("-m") + 1]
esforco = "low" if modo == "esforco" else a[a.index("-c") + 1].split("=")[1]
# como o codex de verdade: cabeçalho, linha `user`, o pacote repetido e, no fim, a resposta e os tokens (ou o erro)
if modo != "semcabecalho":
    if modo == "semcampos":
        # cabeçalho sem as linhas do modelo e do esforço e sem a linha `user`: só o eco do pacote vem depois
        sys.stderr.write("OpenAI Codex\n--------\n--------\n")
    else:
        sys.stderr.write(f"OpenAI Codex\n--------\nmodel: {modelo}\nreasoning effort: {esforco}\n--------\n")
        if modo != "semuser":
            sys.stderr.write("user\n")
    sys.stderr.flush()
    sys.stderr.buffer.write(pacote.encode("utf-8"))
    sys.stderr.buffer.flush()
sys.stderr.write("\nmodel: pegadinha-depois-do-pacote\n")
if modo == "erro":
    sys.stderr.write("ERROR: not logged in\n")
    sys.exit(1)
if modo == "cota":
    sys.stderr.write("ERROR: usage limit reached\n")
    sys.exit(1)
disputa = ""
if modo == "disputa":
    # outro processo que tenta criar o arquivo do --saida enquanto o modelo responde
    try:
        with open(os.environ["SAIDA_DISPUTADA"], "x", encoding="utf-8") as f:
            f.write("arquivo de outro processo")
        disputa = "criei"
    except FileExistsError:
        disputa = "FileExistsError"
if modo != "vazio":
    with open(a[a.index("-o") + 1], "w", encoding="utf-8") as f:
        f.write("RESUMO: pronto\nargumentos: " + " ".join(a) + "\nrecebi o pedido: " + str("texto do pedido" in pacote)
                + "\ndisputa: " + disputa + "\n")
sys.stderr.write("codex\nRESUMO: pronto\n" if modo == "semrodape" else "codex\nRESUMO: pronto\ntokens used\n12.345\n")
'''


def rodar(*args, cwd=RAIZ, env_extra=None, script=SCRIPT):
    env = {k: v for k, v in os.environ.items() if k not in ("CODEX_FALSO", "SAIDA_DISPUTADA")}
    env["CODEX_FALSO_PYTHON"] = sys.executable  # o codex.bat de mentira lê daqui o caminho do Python (ver codex_falso)
    if env_extra:
        env.update(env_extra)
    return subprocess.run([sys.executable, "-B", str(script), *args], capture_output=True, text=True,
                          encoding="utf-8", cwd=cwd, env=env)


def codex_falso(d):
    """Pasta com o codex de mentira. O `.bat` é só ASCII: o caminho do Python vem da variável CODEX_FALSO_PYTHON (posta
    pelo `rodar`) e o da pasta, de `%~dp0`; nenhum dos dois é escrito no arquivo, e assim o Python ou a pasta
    temporária podem ter acento no nome."""
    pasta = pathlib.Path(d) / "bin"
    pasta.mkdir(parents=True)
    (pasta / "codex_falso.py").write_text(CODEX_FALSO, encoding="utf-8")
    (pasta / "codex.bat").write_text('@"%CODEX_FALSO_PYTHON%" -B "%~dp0codex_falso.py" %*\r\n', encoding="ascii")
    return pasta


def so_o_falso(binarios, **mais):
    """Ambiente em que o único `codex` que o script acha é o de mentira (PATH só com a pasta dele e a do sistema): o
    codex de verdade nunca é chamado por estes testes."""
    sistema = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
    return {"PATH": str(binarios) + os.pathsep + sistema, **mais}


def pedido(d, texto="Modo: revisão. texto do pedido"):
    p = pathlib.Path(d) / "pedido.md"
    p.write_text(texto, encoding="utf-8")
    return p


class TestRevisorGpt(unittest.TestCase):
    def test_modelo_e_esforco_fixos_no_comando(self):
        cmd = gpt.comando_codex("codex", pathlib.Path("vazia"), pathlib.Path("resposta.md"))
        self.assertEqual(cmd[cmd.index("-m") + 1], "gpt-6.2-astra")
        self.assertEqual(cmd[cmd.index("-c") + 1], "model_reasoning_effort=medium")
        self.assertEqual(cmd[cmd.index("-s") + 1], "read-only")
        self.assertIn("--ephemeral", cmd)
        self.assertEqual(cmd[-1], "-")

    def test_nao_ha_opcao_de_modelo_nem_de_dados(self):
        with tempfile.TemporaryDirectory() as d:
            for extra in (("--modelo", "outro"), ("--dados", "x")):
                with self.subTest(opcao=extra[0]):
                    r = rodar(str(pedido(d)), *extra, "--simular")
                    self.assertEqual(r.returncode, 2)
                    self.assertIn("unrecognized arguments", r.stderr)

    def test_simulacao(self):
        with tempfile.TemporaryDirectory() as d:
            saida = pathlib.Path(d) / "saida.txt"
            r = rodar(str(pedido(d)), "--fontes", "CLAUDE.md", "src/Domain.gs", "--simular", "--saida", str(saida))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gpt] via codex; modelo gpt-6.2-astra; esforço medium; 3 anexo(s);", r.stderr)
            self.assertEqual(r.stdout, "SIMULAÇÃO: nada foi enviado à OpenAI.\n")
            txt = saida.read_text(encoding="utf-8")
            self.assertTrue(txt.startswith(gpt.pt.ADAPTADOR))
            self.assertIn("===== ANEXO (PEDIDO DE REVISÃO): pedido.md =====", txt)
            self.assertIn("===== ANEXO (arquivo do alvo): src/Domain.gs =====", txt)
            self.assertEqual(txt.count("## Regras invioláveis"), 1)
            self.assertIn("=== ORDEM ===", txt)
            self.assertTrue(txt.rstrip().endswith(gpt.pt.FINAL))

    def test_recusa_arquivo_com_segredo(self):
        with tempfile.TemporaryDirectory() as d:
            for nome in (".env", ".clasp.json", ".clasprc.json", "settings.local.json"):
                arq = pathlib.Path(d) / nome
                arq.write_text("OPENAI_API_KEY=CHAVE-DE-TESTE-123", encoding="utf-8")
                with self.subTest(arquivo=nome):
                    r = rodar(str(pedido(d)), "--fontes", str(arq), "--simular")
                    self.assertEqual(r.returncode, 2, r.stderr)
                    self.assertIn("não é enviado à OpenAI", r.stderr)
                    self.assertNotIn("CHAVE-DE-TESTE-123", r.stdout + r.stderr)

    def test_saida_recusada(self):
        with tempfile.TemporaryDirectory() as d:
            existe = pathlib.Path(d) / "pagina.md"
            existe.write_text("conteúdo que não pode ser perdido", encoding="utf-8")
            ped = pedido(d)
            antes = sorted(os.listdir(d))
            casos = [(str(existe), "arquivo que já existe"),
                     (str(pathlib.Path(d) / "nao-existe" / "r.md"), "pasta que não existe"),
                     (str(pathlib.Path(d) / "relatorio 2026-12-07 10:30.md"), "caractere que o Windows não aceita"),
                     (str(pathlib.Path(d) / "relatorio?.md"), "caractere que o Windows não aceita")]
            for alvo, msg in casos:
                with self.subTest(alvo=alvo):
                    r = rodar(str(ped), "--simular", "--saida", alvo)
                    self.assertEqual(r.returncode, 2, r.stderr)
                    self.assertIn(msg, r.stderr)
                    self.assertNotIn("SIMULAÇÃO", r.stdout)
            self.assertEqual(existe.read_text(encoding="utf-8"), "conteúdo que não pode ser perdido")
            self.assertEqual(sorted(os.listdir(d)), antes)  # nem o arquivo `relatorio 2026-12-07 10`, de 0 byte

    def test_instrucoes_do_pacote(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d).resolve() / "pasta-de-trabalho-xyz"
            pasta.mkdir()
            arq = pedido(pasta)
            saida = pathlib.Path(d) / "saida.txt"
            r = rodar(str(arq), "--simular", "--saida", str(saida))
            self.assertEqual(r.returncode, 0, r.stderr)
            txt = saida.read_text(encoding="utf-8")
            self.assertTrue(txt.startswith(gpt.pt.ADAPTADOR))
            self.assertIn("--- INSTRUÇÕES DO REVISOR ---", txt)
            # o anexo de fora do projeto vai só pelo nome
            self.assertIn("===== ANEXO (PEDIDO DE REVISÃO): pedido.md =====", txt)
            self.assertNotIn("pasta-de-trabalho-xyz", txt)

    def test_codex_ausente_sai_com_2(self):
        with tempfile.TemporaryDirectory() as d:
            vazia = pathlib.Path(d) / "sem-codex"
            vazia.mkdir()
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra={"PATH": str(vazia)})  # PATH sem o codex
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn("Codex CLI (codex) não encontrado", r.stderr)
            self.assertEqual(r.stdout, "")
            self.assertFalse(saida.exists())

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_codex_falso(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--fontes", "src/Code.gs", "--saida", str(saida), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue(r.stdout.startswith("RESUMO: pronto"), r.stdout)
            self.assertIn("recebi o pedido: True", r.stdout)
            self.assertIn("-m gpt-6.2-astra -c model_reasoning_effort=medium -s read-only", r.stdout)
            self.assertNotIn("texto do pedido", r.stdout.split("argumentos:")[1].split("\n")[0])
            self.assertIn("[revisor-gpt] via codex; modelo gpt-6.2-astra; esforço medium", r.stderr)
            self.assertIn("[revisor-gpt] respondeu gpt-6.2-astra, esforço medium; tokens usados: 12.345", r.stderr)
            self.assertEqual(saida.read_text(encoding="utf-8"), r.stdout)
            # a pasta temporária do Codex foi apagada
            self.assertEqual(list(pathlib.Path(apoio_temporario.PASTA_DA_SUITE).glob("revisor_gpt_*")), [])

            for modo, codigo, msg in (("erro", 3, "o Codex CLI falhou (código 1)"), ("vazio", 4, "sem devolver relatório"),
                                      ("modelo", 3, "o relatório foi descartado"),
                                      ("esforco", 3, "o Codex informou modelo gpt-6.2-astra e esforço low")):
                with self.subTest(modo=modo):
                    saida2 = pathlib.Path(d) / f"relatorio-{modo}.md"
                    r = rodar(str(pedido(d)), "--saida", str(saida2), env_extra=so_o_falso(binarios, CODEX_FALSO=modo))
                    self.assertEqual(r.returncode, codigo, r.stderr)
                    self.assertIn(msg, r.stderr)
                    self.assertEqual(r.stdout, "")
                    self.assertFalse(saida2.exists())

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_codex_falso_em_pasta_com_acento(self):
        # o .bat de mentira não leva caminho nenhum escrito: funciona com a pasta (e com o Python) em caminho acentuado
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(pathlib.Path(d) / "pasta acentuada çã é")
            self.assertTrue((binarios / "codex.bat").read_bytes().isascii())
            r = rodar(str(pedido(d)), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue(r.stdout.startswith("RESUMO: pronto"), r.stdout)
            with unittest.mock.patch.object(sys, "executable", "C:\\Programas Ação\\Python é\\python.exe"):
                outro = codex_falso(pathlib.Path(d) / "outra")
            conteudo = (outro / "codex.bat").read_bytes()
            self.assertTrue(conteudo.isascii())
            self.assertNotIn(b"Python", conteudo)
            self.assertIn(b"%CODEX_FALSO_PYTHON%", conteudo)

    @unittest.skipUnless(sys.platform == "win32", "depende de um .exe inválido")
    def test_codex_que_nao_inicia_sai_com_3(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = pathlib.Path(d) / "bin"
            binarios.mkdir()
            (binarios / "codex.exe").write_bytes(b"isto nao e um executavel")
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("não consegui iniciar o Codex CLI", r.stderr)
            self.assertNotIn("Traceback", r.stderr)
            self.assertFalse(saida.exists())

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_arquivo_criado_durante_o_envio_nao_e_sobrescrito(self):
        # o "outro processo" (o codex de mentira) tenta criar o arquivo do --saida enquanto o modelo responde
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--saida", str(saida),
                      env_extra=so_o_falso(binarios, CODEX_FALSO="disputa", SAIDA_DISPUTADA=str(saida)))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("disputa: FileExistsError", r.stdout)
            self.assertNotIn("arquivo de outro processo", saida.read_text(encoding="utf-8"))
            self.assertEqual(saida.read_text(encoding="utf-8"), r.stdout)


class TestTamanho(unittest.TestCase):
    def test_tamanho_conta_como_o_codex(self):
        self.assertEqual(gpt.LIMITE_ENTRADA, 1048576)
        self.assertEqual(gpt.tamanho("ação\n"), 5)  # caracteres, não bytes
        self.assertEqual(gpt.tamanho("a\U0001F600"), 3)  # fora do plano básico conta 2 (para mais, nunca para menos)

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_pacote_acima_do_limite_recusado_antes_do_envio(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d)
            grande = pathlib.Path(d) / "grande.diff"
            grande.write_text("linha de diff\n" * 80000, encoding="utf-8")  # 1.120.000 caracteres
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(ped), "--fontes", str(grande), "--saida", str(saida), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 2, r.stderr)
            m = re.search(r"ERRO: o pacote tem (\d+) caracteres e o Codex só aceita 1048576 \(passa em (\d+)\): nada foi enviado",
                          r.stderr)
            self.assertTrue(m, r.stderr)
            self.assertGreater(int(m.group(1)), 1120000)
            self.assertEqual(int(m.group(1)) - 1048576, int(m.group(2)))
            self.assertEqual(r.stdout, "")  # o codex de mentira não foi chamado (ele devolveria RESUMO)
            self.assertFalse(saida.exists())
            # a linha de abertura traz a medida, e a simulação só avisa
            self.assertIn(f"({m.group(1)} caracteres; o Codex aceita até 1048576)", r.stderr)
            r = rodar(str(ped), "--fontes", str(grande), "--simular", "--saida", str(saida))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("AVISO: o pacote tem", r.stderr)
            self.assertIn("o envio de verdade seria recusado (código 2)", r.stderr)
            # pacote pequeno: sem aviso
            r = rodar(str(ped), "--simular")
            self.assertNotIn("AVISO", r.stderr)


class TestSaidaDoCodex(unittest.TestCase):
    """O cabeçalho, o rodapé e a mensagem de erro do Codex são lidos pela posição do pacote que ele repete no stderr."""

    PACOTE = ("Você roda fora do Claude Code.\n===== ANEXO =====\nmodel: gpt-6.2-astra\nreasoning effort: medium\nuser\n"
              "tokens used\n999\nERROR: usage limit reached\n=== ORDEM ===\nResponda só com o relatório.\n")
    TOPO = "OpenAI Codex\n--------\nmodel: gpt-6.2-astra\nreasoning effort: medium\n--------\n"

    def test_cabecalho_ignora_o_que_vem_no_pacote(self):
        err = "OpenAI Codex\nmodel: gpt-6.2-astra\nreasoning effort: medium\n--------\nuser\nmodel: outro\n"
        self.assertEqual(gpt.cabecalho(err), ("gpt-6.2-astra", "medium"))
        self.assertEqual(gpt.cabecalho("nada"), (None, None))

    def test_cabecalho_sem_separador(self):
        pacote = "Você roda fora do Claude Code.\nmodel: outro\nreasoning effort: low\n"
        topo = "OpenAI Codex\n--------\nmodel: gpt-6.2-astra\nreasoning effort: medium\n--------\n"
        # sem a linha `user`, o cabeçalho vai até o começo do pacote repetido
        self.assertEqual(gpt.cabecalho(topo + pacote, pacote), ("gpt-6.2-astra", "medium"))
        # sem `user` e sem o pacote repetido, não há cabeçalho reconhecido: o stderr inteiro não é vasculhado
        self.assertEqual(gpt.cabecalho("model: gpt-6.2-astra\nreasoning effort: medium\n", pacote), (None, None))
        self.assertEqual(gpt.cabecalho("model: gpt-6.2-astra\nreasoning effort: medium\n"), (None, None))
        # o que vem depois de `user` nunca conta, nem quando o cabeçalho não traz os campos
        self.assertEqual(gpt.cabecalho("OpenAI Codex\n--------\nuser\n" + topo + pacote, pacote), (None, None))

    def test_eco(self):
        err = self.TOPO + "user\n" + self.PACOTE + "codex\nRESUMO: pronto\n"
        i, f = gpt.eco(err, self.PACOTE)
        self.assertEqual(err[i:f], self.PACOTE)
        # a última linha do pacote, repetida depois (na resposta do modelo, por exemplo), só alarga o que conta como eco
        i, f = gpt.eco(err + "Responda só com o relatório.\nfim\n", self.PACOTE)
        self.assertEqual(err[:i], self.TOPO + "user\n")
        self.assertEqual((err + "Responda só com o relatório.\nfim\n")[f:], "fim\n")
        self.assertEqual(gpt.eco("nada do pacote\n", self.PACOTE), (-1, -1))
        self.assertEqual(gpt.eco(self.PACOTE.split("\n", 1)[1], self.PACOTE), (-1, -1))  # sem o começo, não há eco
        self.assertEqual(gpt.eco(err, ""), (-1, -1))

    def test_cabecalho_nao_aceita_user_de_dentro_do_pacote(self):
        # cabeçalho de verdade sem os campos e sem a linha `user`; o eco do pacote traz model, effort e `user`
        err = "OpenAI Codex\n--------\n--------\n" + self.PACOTE + "codex\nRESUMO: pronto\n"
        self.assertEqual(gpt.cabecalho(err, self.PACOTE), (None, None))
        # eco que perdeu a primeira linha: não dá para delimitar, e a linha `user` de dentro dele não serve de limite
        err = "OpenAI Codex\n--------\n--------\n" + self.PACOTE.split("\n", 1)[1]
        self.assertEqual(gpt.cabecalho(err, self.PACOTE), (None, None))
        # linha `user` de verdade, mas sem o eco do pacote: também não é reconhecido (não dá para saber de onde ela é)
        self.assertEqual(gpt.cabecalho(self.TOPO + "user\n", self.PACOTE), (None, None))
        # o caso normal continua valendo, com a linha `user` e sem ela, e não com `user` na primeira linha
        self.assertEqual(gpt.cabecalho(self.TOPO + "user\n" + self.PACOTE, self.PACOTE), ("gpt-6.2-astra", "medium"))
        self.assertEqual(gpt.cabecalho(self.TOPO + self.PACOTE, self.PACOTE), ("gpt-6.2-astra", "medium"))
        self.assertEqual(gpt.cabecalho("user\n" + self.TOPO + self.PACOTE, self.PACOTE), (None, None))

    def test_tokens_do_rodape(self):
        err = "user\nanexo que fala em\ntokens used\n999\ncodex\nRESUMO: pronto\ntokens used\n12.345\n"
        self.assertEqual(gpt.tokens_usados(err), "12.345")
        self.assertEqual(gpt.tokens_usados("nada"), "?")

    def test_tokens_so_do_rodape(self):
        base = self.TOPO + "user\n" + self.PACOTE
        # sem rodapé de verdade, a contagem escrita no anexo não vira o consumo
        self.assertEqual(gpt.tokens_usados(base + "codex\nRESUMO: pronto\n", self.PACOTE), "?")
        self.assertEqual(gpt.tokens_usados(base + "codex\nRESUMO: pronto\ntokens used\n12.345\n", self.PACOTE), "12.345")
        # eco sem fim (falta a última linha do pacote): não há rodapé reconhecido
        cortado = self.TOPO + "user\n" + self.PACOTE.rsplit("\n", 2)[0] + "\n"
        self.assertEqual(gpt.tokens_usados(cortado, self.PACOTE), "?")
        # a contagem escrita no relatório, que o Codex repete depois do pacote, também não conta
        relatorio = "RESUMO: pronto\no código diz\ntokens used\n777"
        self.assertEqual(gpt.tokens_usados(base + "codex\n" + relatorio + "\n", self.PACOTE, relatorio), "?")
        self.assertEqual(gpt.tokens_usados(base + "codex\n" + relatorio + "\ntokens used\n12.345\n", self.PACOTE, relatorio),
                         "12.345")

    def test_sem_eco(self):
        pacote = "linha 1 do pedido\n  DADO-SIGILOSO: 000  \n\nERRO que está no pacote\n"
        err = "cabeçalho\nuser\nlinha 1 do pedido\nDADO-SIGILOSO: 000\n\nERROR: usage limit\n"
        # aqui o eco não tem fim (falta a última linha do pacote): saem as linhas iguais às do pacote, com o aviso
        self.assertEqual(gpt.sem_eco(err, pacote), "cabeçalho\nuser\n\nERROR: usage limit\n" + gpt.AVISO_ECO)
        # com o eco inteiro, ele sai pela posição, sem aviso, e o que vem antes e depois fica como veio
        err = "cabeçalho\nuser\nlinha 1 do pedido\n  DADO-SIGILOSO: 000  \n\nERRO que está no pacote\n\nERROR: usage limit\n"
        self.assertEqual(gpt.sem_eco(err, pacote), "cabeçalho\nuser\n\nERROR: usage limit")
        # saída sem nada do pacote (o stdout do Codex, por exemplo): fica como veio, sem aviso
        self.assertEqual(gpt.sem_eco("ERROR: usage limit\n", pacote), "ERROR: usage limit")

    def test_sem_eco_guarda_a_mensagem_igual_a_linha_de_anexo(self):
        err = self.TOPO + "user\n" + self.PACOTE + "\nERROR: usage limit reached\n"
        self.assertEqual(gpt.sem_eco(err, self.PACOTE), self.TOPO + "user\n\nERROR: usage limit reached")
        # eco sem fim: vale a regra das linhas iguais, a linha do erro sai junto, e o aviso diz isso
        cortado = self.TOPO + "user\n" + self.PACOTE.rsplit("\n", 2)[0] + "\nERROR: usage limit reached\n"
        limpo = gpt.sem_eco(cortado, self.PACOTE)
        self.assertNotIn("ERROR: usage limit reached", limpo)
        self.assertNotIn("ANEXO", limpo)
        self.assertTrue(limpo.endswith(gpt.AVISO_ECO))
        # o aviso não é cortado quando a mensagem passa do tamanho
        self.assertTrue(gpt.cauda("x" * 5000 + "\n" + gpt.AVISO_ECO).endswith(gpt.AVISO_ECO))
        self.assertEqual(len(gpt.cauda("x" * 5000)), 1500)

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_falha_do_codex_nao_copia_o_pedido_para_o_erro(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d, "texto do pedido\nDADO-SIGILOSO-123\n")
            r = rodar(str(ped), env_extra=so_o_falso(binarios, CODEX_FALSO="erro"))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("ERROR: not logged in", r.stderr)
            self.assertIn("DICA: entre uma vez com a conta ChatGPT", r.stderr)
            erro = r.stderr[r.stderr.index("ERRO: o Codex CLI falhou"):]
            self.assertNotIn("DADO-SIGILOSO-123", erro)
            self.assertNotIn("texto do pedido", erro)
            self.assertNotIn("=== ORDEM ===", erro)

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_cota_com_a_mesma_linha_num_anexo(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d, "texto do pedido\nDADO-SIGILOSO-123\nERROR: usage limit reached\n")
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(ped), "--saida", str(saida), env_extra=so_o_falso(binarios, CODEX_FALSO="cota"))
            self.assertEqual(r.returncode, 3, r.stderr)
            erro = r.stderr[r.stderr.index("ERRO: o Codex CLI falhou"):]
            self.assertIn("ERROR: usage limit reached", erro)
            self.assertNotIn("DADO-SIGILOSO-123", erro)
            self.assertNotIn("texto do pedido", erro)
            self.assertNotIn("AVISO do script", erro)
            self.assertFalse(saida.exists())

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_codex_falso_com_pegadinhas_no_pacote(self):
        # o pacote, que o codex repete no stderr, traz linhas `model:`, `reasoning effort:` e `tokens used`
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d, "texto do pedido\nmodel: outro\nreasoning effort: low\ntokens used\n999\n")
            r = rodar(str(ped), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gpt] respondeu gpt-6.2-astra, esforço medium; tokens usados: 12.345", r.stderr)
            # sem a linha `user`: o cabeçalho ainda é reconhecido, pelo começo do pacote repetido
            r = rodar(str(ped), env_extra=so_o_falso(binarios, CODEX_FALSO="semuser"))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gpt] respondeu gpt-6.2-astra, esforço medium", r.stderr)
            # sem cabeçalho reconhecível (nem `user`, nem pacote repetido): relatório descartado
            r = rodar(str(ped), env_extra=so_o_falso(binarios, CODEX_FALSO="semcabecalho"))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("o relatório foi descartado", r.stderr)
            self.assertIn("o cabeçalho do Codex não pôde ser delimitado", r.stderr)
            self.assertEqual(r.stdout, "")

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_codex_sem_campos_e_pacote_com_user_e_descartado(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d, "texto do pedido\nmodel: gpt-6.2-astra\nreasoning effort: medium\nuser\nmais texto\n")
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(ped), "--saida", str(saida), env_extra=so_o_falso(binarios, CODEX_FALSO="semcampos"))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("o Codex informou modelo ? e esforço ?", r.stderr)
            self.assertIn("o relatório foi descartado", r.stderr)
            self.assertEqual(r.stdout, "")
            self.assertFalse(saida.exists())
            # com o cabeçalho de verdade, o mesmo pedido passa: a linha `user` do anexo não atrapalha
            r = rodar(str(ped), "--saida", str(saida), env_extra=so_o_falso(binarios))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gpt] respondeu gpt-6.2-astra, esforço medium; tokens usados: 12.345", r.stderr)

    @unittest.skipUnless(sys.platform == "win32", "o codex falso é um .bat")
    def test_codex_sem_rodape_nao_usa_a_contagem_do_anexo(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = codex_falso(d)
            ped = pedido(d, "texto do pedido\ntokens used\n999\n")
            r = rodar(str(ped), env_extra=so_o_falso(binarios, CODEX_FALSO="semrodape"))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gpt] respondeu gpt-6.2-astra, esforço medium; tokens usados: ?", r.stderr)
            self.assertNotIn("tokens usados: 999", r.stderr)


if __name__ == "__main__":
    unittest.main()
