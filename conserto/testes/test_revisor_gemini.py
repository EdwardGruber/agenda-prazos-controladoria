import apoio_temporario  # noqa: F401  (primeiro: a pasta temporária da suíte fica fora do projeto)
import importlib.util
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
SCRIPT = RAIZ / "conserto" / "revisor_gemini.py"

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("revisor_gemini", SCRIPT)
rg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rg)

# agy de mentira: lê o pacote na pasta do --add-dir e devolve o JSON que o script espera, contando o que recebeu.
AGY_FALSO = r'''import json, os, pathlib, sys
a = sys.argv[1:]
modo = os.environ.get("AGY_FALSO", "ok")
pasta = pathlib.Path(a[a.index("--add-dir") + 1])
pacote = (pasta / "pacote_revisao.md").read_text(encoding="utf-8")
modelo = a[a.index("--model") + 1]
if modo == "erro":
    sys.stdout.write(json.dumps({"status": "ERROR", "error": {"message": "quota exceeded"}}))
    sys.exit(1)
if modo == "lixo":
    sys.stdout.write("isto nao e json")
    sys.exit(0)
disputa = ""
if modo == "disputa":
    # outro processo que tenta criar o arquivo do --saida enquanto o modelo responde
    try:
        with open(os.environ["SAIDA_DISPUTADA"], "x", encoding="utf-8") as f:
            f.write("arquivo de outro processo")
        disputa = "criei"
    except FileExistsError:
        disputa = "FileExistsError"
mesma = os.path.normcase(os.path.realpath(os.getcwd())) == os.path.normcase(os.path.realpath(pasta))
r = {"status": "SUCCESS", "num_turns": 1, "duration_seconds": 1.0, "usage": {"input_tokens": 10, "output_tokens": 5},
     "response": "RESUMO: pronto\nmodelo recebido: " + modelo + "\nrecebi o pedido: " + str("texto do pedido" in pacote)
                 + "\nmodo: " + a[a.index("--mode") + 1] + "\nadd-dir: " + str(a.count("--add-dir"))
                 + "\npasta de trabalho e a do pacote: " + str(mesma)
                 + "\narquivos na pasta: " + ",".join(sorted(os.listdir(pasta)))
                 + "\ndisputa: " + disputa + "\n"}
if modo == "modelo":
    r["model"] = "outro-modelo"
if modo == "modelo_igual":
    r["model"] = modelo
sys.stdout.buffer.write(json.dumps(r).encode("utf-8"))
'''


def rodar(*args, cwd=RAIZ, env_extra=None):
    # Ambiente sem a variável de modelo, para o resultado não depender de quem roda os testes.
    env = {k: v for k, v in os.environ.items() if k not in ("GEMINI_MODELO", "AGY_FALSO", "SAIDA_DISPUTADA")}
    if env_extra:
        env.update(env_extra)
    return subprocess.run([sys.executable, "-B", str(SCRIPT), *args], capture_output=True, text=True,
                          encoding="utf-8", cwd=cwd, env=env)


def agy_falso(d):
    """Pasta com o agy de mentira. O `.bat` é só ASCII: o caminho do Python vem da variável AGY_FALSO_PYTHON (posta
    por so_o_falso) e o da pasta, de `%~dp0`; nenhum dos dois é escrito no arquivo."""
    pasta = pathlib.Path(d) / "bin"
    pasta.mkdir(parents=True)
    (pasta / "agy_falso.py").write_text(AGY_FALSO, encoding="utf-8")
    (pasta / "agy.bat").write_text('@"%AGY_FALSO_PYTHON%" -B "%~dp0agy_falso.py" %*\r\n', encoding="ascii")
    return pasta


def so_o_falso(binarios, d, **mais):
    """Ambiente em que o único `agy` que o script acha é o de mentira: PATH só com a pasta dele e a do sistema, e
    LOCALAPPDATA numa pasta temporária (o script também procura o agy em %LOCALAPPDATA%\\agy\\bin). O agy de verdade
    nunca é chamado por estes testes."""
    sistema = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
    return {"PATH": str(binarios) + os.pathsep + sistema, "LOCALAPPDATA": str(pathlib.Path(d) / "sem-agy"),
            "AGY_FALSO_PYTHON": sys.executable, **mais}


def pedido(d, texto="Modo: revisão. texto do pedido"):
    p = pathlib.Path(d) / "pedido.md"
    p.write_text(texto, encoding="utf-8")
    return p


class TestRevisorGemini(unittest.TestCase):
    def test_comando_agy_com_modelo_fixo(self):
        cmd = rg.comando_agy("agy", "prompt", pathlib.Path("pasta"))
        self.assertEqual(cmd[-2:], ["--model", "gemini-4-neon-high"])
        self.assertEqual(cmd[cmd.index("--mode") + 1], "plan")
        self.assertEqual(cmd[cmd.index("--output-format") + 1], "json")
        self.assertEqual(cmd.count("--add-dir"), 1)
        self.assertEqual(cmd[cmd.index("--add-dir") + 1], "pasta")

    def test_nao_ha_opcao_de_modelo(self):
        with tempfile.TemporaryDirectory() as d:
            r = rodar(str(pedido(d)), "--modelo", "outro", "--simular")
            self.assertEqual(r.returncode, 2)
            self.assertIn("unrecognized arguments", r.stderr)

    def test_sem_pedido_sai_com_2(self):
        r = rodar("--simular")
        self.assertEqual(r.returncode, 2)
        self.assertIn("informe o pedido de revisão", r.stderr)

    def test_simulacao(self):
        with tempfile.TemporaryDirectory() as d:
            saida = pathlib.Path(d) / "saida.txt"
            r = rodar(str(pedido(d)), "--fontes", "CLAUDE.md", "src/Code.gs", "--simular", "--saida", str(saida),
                      env_extra={"GEMINI_MODELO": "outro-modelo-qualquer"})
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gemini] via cli; modelo gemini-4-neon-high; 3 anexo(s);", r.stderr)
            self.assertIn("[revisor-gemini]   arquivo do alvo: CLAUDE.md (já no anexo de regras)", r.stderr)
            self.assertIn("[revisor-gemini] simulação gravada em", r.stderr)
            self.assertEqual(r.stdout, "SIMULAÇÃO: nada foi enviado ao Google.\n")
            txt = saida.read_text(encoding="utf-8")
            self.assertTrue(txt.startswith(rg.pt.ADAPTADOR))
            self.assertIn("===== ANEXO (PEDIDO DE REVISÃO): pedido.md =====", txt)
            self.assertIn("===== ANEXO (arquivo do alvo): src/Code.gs =====", txt)
            self.assertEqual(txt.count("## Regras invioláveis"), 1)

    def test_recusa_segredo_antes_de_tudo(self):
        with tempfile.TemporaryDirectory() as d:
            segredo = pathlib.Path(d) / ".clasp.json"
            segredo.write_text('{"scriptId": "CHAVE-DE-TESTE-123"}', encoding="utf-8")
            saida = pathlib.Path(d) / "saida.txt"
            r = rodar(str(pedido(d)), "--fontes", str(segredo), "--simular", "--saida", str(saida))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn("não é enviado ao Google", r.stderr)
            self.assertNotIn("CHAVE-DE-TESTE-123", r.stdout + r.stderr)
            self.assertFalse(saida.exists())

    @unittest.skipUnless(sys.platform == "win32", "o agy falso é um .bat")
    def test_agy_falso_de_ponta_a_ponta(self):
        with tempfile.TemporaryDirectory() as d:
            env = so_o_falso(agy_falso(d), d, GEMINI_MODELO="outro-modelo-qualquer")
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--fontes", "src/Code.gs", "--saida", str(saida), env_extra=env)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue(r.stdout.startswith("RESUMO: pronto"), r.stdout)
            self.assertIn("modelo recebido: gemini-4-neon-high", r.stdout)
            self.assertIn("recebi o pedido: True", r.stdout)
            self.assertIn("modo: plan", r.stdout)
            # o agy só recebe a pasta do pacote, que é também a pasta de trabalho dele, e nela só há o pacote
            self.assertIn("add-dir: 1", r.stdout)
            self.assertIn("pasta de trabalho e a do pacote: True", r.stdout)
            self.assertIn("arquivos na pasta: pacote_revisao.md", r.stdout)
            self.assertIn("[revisor-gemini] via cli; modelo gemini-4-neon-high", r.stderr)
            self.assertIn("o agy não informou o modelo usado (campos da resposta: duration_seconds, num_turns, response, "
                          "status, usage); o modelo pedido foi gemini-4-neon-high", r.stderr)
            self.assertIn("[revisor-gemini] tokens: entrada 10, saída 5", r.stderr)
            self.assertEqual(saida.read_text(encoding="utf-8"), r.stdout)
            # a pasta temporária do pacote foi apagada
            self.assertEqual(list(pathlib.Path(apoio_temporario.PASTA_DA_SUITE).glob("revisor_gemini_*")), [])

    @unittest.skipUnless(sys.platform == "win32", "o agy falso é um .bat")
    def test_envio_que_falha_nao_deixa_arquivo_reservado(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = agy_falso(d)
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=so_o_falso(binarios, d, AGY_FALSO="erro"))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("o Antigravity CLI falhou (código 1, status ERROR): quota exceeded", r.stderr)
            self.assertEqual(r.stdout, "")
            self.assertFalse(saida.exists())
            # resposta que não é JSON: também é falha do agy
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=so_o_falso(binarios, d, AGY_FALSO="lixo"))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("o Antigravity CLI falhou (código 0, status ?): isto nao e json", r.stderr)
            self.assertFalse(saida.exists())
            # sem agy nenhum: código 2, e a reserva também não fica
            vazia = pathlib.Path(d) / "sem-agy-no-path"
            vazia.mkdir()
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=so_o_falso(vazia, d))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn("Antigravity CLI (agy) não encontrado", r.stderr)
            self.assertFalse(saida.exists())

    @unittest.skipUnless(sys.platform == "win32", "o agy falso é um .bat")
    def test_arquivo_criado_durante_o_envio_nao_e_sobrescrito(self):
        # o "outro processo" (o agy de mentira) tenta criar o arquivo do --saida enquanto o modelo responde
        with tempfile.TemporaryDirectory() as d:
            saida = pathlib.Path(d) / "relatorio.md"
            env = so_o_falso(agy_falso(d), d, AGY_FALSO="disputa", SAIDA_DISPUTADA=str(saida))
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=env)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("disputa: FileExistsError", r.stdout)
            self.assertNotIn("arquivo de outro processo", saida.read_text(encoding="utf-8"))
            self.assertEqual(saida.read_text(encoding="utf-8"), r.stdout)

    @unittest.skipUnless(sys.platform == "win32", "depende de um .exe inválido")
    def test_agy_que_nao_inicia_sai_com_3(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = pathlib.Path(d) / "bin"
            binarios.mkdir()
            (binarios / "agy.exe").write_bytes(b"isto nao e um executavel")
            saida = pathlib.Path(d) / "relatorio.md"
            r = rodar(str(pedido(d)), "--saida", str(saida), env_extra=so_o_falso(binarios, d))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("não consegui iniciar o Antigravity CLI", r.stderr)
            self.assertNotIn("Traceback", r.stderr)
            self.assertFalse(saida.exists())
            # o mesmo no --listar-modelos
            r = rodar("--listar-modelos", env_extra=so_o_falso(binarios, d))
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("não consegui iniciar o Antigravity CLI", r.stderr)
            self.assertNotIn("Traceback", r.stderr)

    @unittest.skipUnless(sys.platform == "win32", "o agy falso é um .bat")
    def test_modelo_informado_pelo_agy(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = agy_falso(d)
            r = rodar(str(pedido(d)), env_extra=so_o_falso(binarios, d, AGY_FALSO="modelo"))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("[revisor-gemini] modelo informado pelo agy: outro-modelo (AVISO: o modelo pedido foi "
                          "gemini-4-neon-high)", r.stderr)
            r = rodar(str(pedido(d)), env_extra=so_o_falso(binarios, d, AGY_FALSO="modelo_igual"))
            self.assertIn("[revisor-gemini] modelo informado pelo agy: gemini-4-neon-high\n", r.stderr)
            self.assertNotIn("AVISO", r.stderr)

    @unittest.skipUnless(sys.platform == "win32", "o agy falso é um .bat")
    def test_listar_modelos_repassa_o_codigo_do_agy(self):
        with tempfile.TemporaryDirectory() as d:
            binarios = pathlib.Path(d) / "bin"
            binarios.mkdir()
            (binarios / "agy.bat").write_text("@exit /b 7\r\n", encoding="ascii")
            r = rodar("--listar-modelos", env_extra=so_o_falso(binarios, d))
            self.assertEqual(r.returncode, 7, r.stderr)


if __name__ == "__main__":
    unittest.main()
