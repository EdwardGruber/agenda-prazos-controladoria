import apoio_temporario  # noqa: F401  (primeiro: a pasta temporária da suíte fica fora do projeto)
import contextlib
import io
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest
import unittest.mock

RAIZ = pathlib.Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(RAIZ / "conserto"))
import ponte as pt  # noqa: E402


def saida_do_script(funcao, *args):
    """Roda `funcao` esperando que o script saia (SystemExit); devolve (código, stderr). Sem saída, o código é None."""
    with contextlib.redirect_stderr(io.StringIO()) as err, contextlib.redirect_stdout(io.StringIO()):
        try:
            funcao(*args)
        except SystemExit as e:
            return e.code, err.getvalue()
    return None, err.getvalue()


def rodar(script, *args, cwd=RAIZ):
    return subprocess.run([sys.executable, "-B", str(script), *args], capture_output=True, text=True,
                          encoding="utf-8", cwd=cwd)


def projeto_de_mentira(d):
    """Cópia do que as pontes leem (elas mesmas, o CLAUDE.md e o revisor.md) num projeto de mentira dentro da pasta
    temporária `d`: a recusa de gravar o --saida dentro do projeto é testada ali, e não no projeto de verdade (se a
    recusa regredir, o arquivo cai na pasta temporária)."""
    proj = pathlib.Path(d).resolve() / "projeto"
    (proj / "conserto").mkdir(parents=True)
    (proj / ".claude" / "agents").mkdir(parents=True)
    for nome in ("ponte.py", "revisor_gemini.py", "revisor_gpt.py"):
        shutil.copyfile(RAIZ / "conserto" / nome, proj / "conserto" / nome)
    shutil.copyfile(RAIZ / "CLAUDE.md", proj / "CLAUDE.md")
    shutil.copyfile(RAIZ / ".claude" / "agents" / "revisor.md", proj / ".claude" / "agents" / "revisor.md")
    return proj


class _ArquivoQueNaoGrava:
    """Arquivo aberto cuja escrita falha (disco cheio, rede que caiu), para testar a entrega do relatório."""

    def __init__(self, real):
        self.real = real

    def write(self, texto):
        raise OSError(28, "No space left on device")

    def close(self):
        self.real.close()


class _ArquivoTrocadoAoFechar:
    """Arquivo aberto que, logo depois de fechado, é apagado por "outro processo", que cria outro arquivo com o mesmo
    nome: é o intervalo entre o fechamento da reserva e a remoção dela."""

    def __init__(self, real, alvo):
        self.real, self.alvo = real, alvo

    def close(self):
        self.real.close()
        os.unlink(self.alvo)
        self.alvo.write_text("arquivo de outro processo", encoding="utf-8")


class TestSuite(unittest.TestCase):
    def test_todo_teste_importa_o_apoio_primeiro(self):
        for arq in sorted(pathlib.Path(__file__).parent.glob("test_*.py")):
            with self.subTest(arquivo=arq.name):
                linhas = [l for l in arq.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
                self.assertTrue(linhas[0].startswith("import apoio_temporario"), linhas[0])

    def test_pasta_da_suite_fora_do_projeto(self):
        self.assertFalse(apoio_temporario.dentro_de(apoio_temporario.PASTA_DA_SUITE, RAIZ))
        self.assertEqual(tempfile.gettempdir(), apoio_temporario.PASTA_DA_SUITE)
        self.assertEqual(os.environ["TEMP"], apoio_temporario.PASTA_DA_SUITE)

    def test_candidata_recusada_pelo_caminho(self):
        antes = sorted(os.listdir(RAIZ))
        lista = [("relativa", "."), ("dentro", str(RAIZ)), ("inexistente", str(RAIZ / "pasta-que-nao-existe-xyz"))]
        with self.assertRaises(RuntimeError) as c:
            apoio_temporario.criar_pasta_da_suite(lista, RAIZ)
        msg = str(c.exception)
        self.assertIn("não é caminho absoluto", msg)
        self.assertIn("fica dentro do projeto", msg)
        self.assertIn("não é pasta que exista", msg)
        self.assertEqual(sorted(os.listdir(RAIZ)), antes)


class TestPacote(unittest.TestCase):
    def test_instrucoes_do_revisor_sem_frontmatter(self):
        t = pt.instrucoes()
        self.assertTrue(t.startswith(pt.ADAPTADOR))
        self.assertIn("RESUMO:", t)
        self.assertIn("CONFERÊNCIA", t)
        self.assertNotIn("name: revisor", t)
        self.assertNotIn("model: claude", t)

    def test_montar(self):
        with tempfile.TemporaryDirectory() as d:
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_text("Modo: revisão. texto do pedido", encoding="utf-8")
            texto, resumo = pt.montar(str(ped), ["src/Domain.gs", "CLAUDE.md", "README.md", "src/Domain.gs"])
            self.assertIn("=== MENSAGEM ===", texto)
            self.assertIn("===== ANEXO (regras): CLAUDE.md =====", texto)
            self.assertIn("===== ANEXO (PEDIDO DE REVISÃO): pedido.md =====", texto)
            self.assertIn("texto do pedido", texto)
            self.assertIn("===== ANEXO (arquivo do alvo): src/Domain.gs =====", texto)
            self.assertEqual(texto.count("===== ANEXO (arquivo do alvo): src/Domain.gs ====="), 1)  # repetido, vai uma vez
            self.assertIn("===== FIM DO ANEXO: README.md =====", texto)
            # o CLAUDE.md vai uma vez só, no anexo de regras
            self.assertEqual(texto.count("## Regras invioláveis"), 1)
            self.assertIn("que não se repete", texto)
            self.assertIn(("arquivo do alvo", "CLAUDE.md", "já no anexo de regras"), resumo)
            self.assertEqual(len(resumo), 4)

    def test_anexos_de_texto(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d)
            ped = pasta / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            (pasta / "sample-data").mkdir()
            nomes = ["Code.gs", "Index.html", "Styles.css", "manifest.webmanifest", ".claspignore",
                     ".clasp.json.example", "app.js", "pages.yml", "rodada-1.diff", "sample-data/ficticio.csv"]
            for nome in nomes:
                (pasta / nome).write_text(f"conteúdo de {nome}", encoding="utf-8")
            texto, resumo = pt.montar(str(ped), [str(pasta / n) for n in nomes])
            for nome in nomes:
                self.assertIn(f"conteúdo de {nome}", texto)
            self.assertEqual(len(resumo), len(nomes) + 1)

    def test_texto_em_cp1252(self):
        with tempfile.TemporaryDirectory() as d:
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_bytes("ação".encode("cp1252"))
            texto, _ = pt.montar(str(ped), [])
            self.assertIn("ação", texto)

    def test_recusa_arquivo_com_segredo(self):
        nomes = (".env", ".env.local", "producao.env", ".clasp.json", ".clasprc.json", "credentials-escritorio.json",
                 "client_secret_123.json", "token-google.json", "chave.pem", "privada.KEY", "banco-neon.json",
                 "neon-credentials", "database-credentials.txt", "settings.local.json")
        with tempfile.TemporaryDirectory() as d:
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            for nome in nomes:
                arq = pathlib.Path(d) / nome
                arq.write_text("CHAVE-DE-TESTE-123", encoding="utf-8")
                for onde, args in (("fontes", (str(ped), [str(arq)])), ("pedido", (str(arq), []))):
                    with self.subTest(arquivo=nome, onde=onde):
                        codigo, err = saida_do_script(pt.montar, *args)
                        self.assertEqual(codigo, 2, err)
                        self.assertIn("pode conter segredo", err)
                        self.assertNotIn("CHAVE-DE-TESTE-123", err)

    def test_recusa_segredo_pelo_destino_do_link(self):
        with tempfile.TemporaryDirectory() as d:
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            segredo = pathlib.Path(d) / ".clasprc.json"
            segredo.write_text("CHAVE-DE-TESTE-123", encoding="utf-8")
            link = pathlib.Path(d) / "notas.md"
            try:
                link.symlink_to(segredo)
            except OSError:
                self.skipTest("o sistema não deixou criar o link")
            codigo, err = saida_do_script(pt.montar, str(ped), [str(link)])
            self.assertEqual(codigo, 2, err)
            self.assertIn("pode conter segredo", err)
            self.assertNotIn("CHAVE-DE-TESTE-123", err)

    def test_recusa_dado_real(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d)
            ped = pasta / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            (pasta / "data-real").mkdir()
            for nome in ("agenda.xlsx", "Prazos.XLS", "macro.xlsm", "planilha.ods", "exportacao.csv",
                         "data-real/prazos.md"):
                arq = pasta / nome
                arq.write_text("CLIENTE-REAL-123", encoding="utf-8")
                with self.subTest(arquivo=nome):
                    codigo, err = saida_do_script(pt.montar, str(ped), [str(arq)])
                    self.assertEqual(codigo, 2, err)
                    self.assertIn("dado real do escritório", err)
                    self.assertNotIn("CLIENTE-REAL-123", err)

    def test_recusa_anexo_que_nao_e_texto(self):
        with tempfile.TemporaryDirectory() as d:
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            for nome in ("peca.pdf", "icone.png", "modelo.docx"):
                arq = pathlib.Path(d) / nome
                arq.write_bytes(b"conteudo binario")
                with self.subTest(arquivo=nome):
                    codigo, err = saida_do_script(pt.montar, str(ped), [str(arq)])
                    self.assertEqual(codigo, 2, err)
                    self.assertIn("tipo de arquivo não suportado", err)

    def test_arquivo_que_nao_existe(self):
        codigo, err = saida_do_script(pt.montar, str(RAIZ / "nao-existe-xyz.md"), [])
        self.assertEqual(codigo, 2)
        self.assertIn("arquivo não encontrado", err)

    def test_rotulos_do_pacote(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = pathlib.Path(d) / "rodada-1" / "Domain.gs", pathlib.Path(d) / "rodada-2" / "Domain.gs"
            c, e = pathlib.Path(d) / "pedido.md", pathlib.Path(d) / "copia" / "CLAUDE.md"
            dentro = pt.RAIZ / "CLAUDE.md"
            rot = pt.rotulos_do_pacote([c, a, b, e, dentro, c])
            self.assertEqual(rot[c], "pedido.md")
            self.assertEqual(rot[a], "rodada-1/Domain.gs")
            self.assertEqual(rot[b], "rodada-2/Domain.gs")
            self.assertEqual(rot[e], "copia/CLAUDE.md")
            self.assertEqual(rot[dentro], "CLAUDE.md")
            self.assertEqual(len(set(rot.values())), len(rot))
            # com o nome e a pasta imediata iguais, entra mais uma pasta de cima, e não um número
            x, y = pathlib.Path(d) / "r0" / "src" / "Code.gs", pathlib.Path(d) / "r1" / "src" / "Code.gs"
            z = pathlib.Path(d) / "r1" / "src" / "Config.gs"
            rot = pt.rotulos_do_pacote([x, y, z])
            self.assertEqual((rot[x], rot[y], rot[z]), ("r0/src/Code.gs", "r1/src/Code.gs", "Config.gs"))
            # o de fora que se chama CLAUDE.md nunca sai como `CLAUDE.md`, que é o rótulo do anexo de regras
            self.assertEqual(pt.rotulos_do_pacote([c, e])[e], "copia/CLAUDE.md")

    def test_caminho_de_fora_do_projeto_nao_vai_no_pacote(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = pathlib.Path(d).resolve() / "conserto-de-teste-xyz"
            pasta.mkdir()
            ped, alvo = pasta / "pedido.md", pasta / "rodada-1.diff"
            ped.write_text("Modo: revisão", encoding="utf-8")
            alvo.write_text("diff de teste", encoding="utf-8")
            texto, resumo = pt.montar(str(ped), [str(alvo), "CLAUDE.md"])
            self.assertIn("===== ANEXO (PEDIDO DE REVISÃO): pedido.md =====", texto)
            self.assertIn("===== ANEXO (arquivo do alvo): rodada-1.diff =====", texto)
            self.assertIn("===== FIM DO ANEXO: rodada-1.diff =====", texto)
            self.assertNotIn("conserto-de-teste-xyz", texto)
            # no resumo, que fica neste computador, o caminho inteiro aparece
            self.assertIn(("arquivo do alvo", "rodada-1.diff", f"texto 13 caracteres; de {alvo}"), resumo)


class TestSaida(unittest.TestCase):
    def test_nome_invalido_no_windows(self):
        for bom in (r"C:\pasta\relatorio 2026-12-07-103000.md", "relatorio.md", r"\\?\C:\pasta\r.md", "pasta/r.md",
                    r"\\servidor\pasta\r.md"):
            self.assertIsNone(pt.nome_invalido_no_windows(bom), bom)
        for ruim, c in ((r"C:\pasta\relatorio 10:30.md", ":"), ("rel?.md", "?"), ("a*b.md", "*"), ('a"b.md', '"'),
                        ("a<b.md", "<"), ("a>b.md", ">"), ("a|b.md", "|"), ("a\tb.md", "\t"), (r"C:\x\C:r.md", ":")):
            self.assertEqual(pt.nome_invalido_no_windows(ruim), c, ruim)

    def test_conferir_saida(self):
        with tempfile.TemporaryDirectory() as d:
            existe = pathlib.Path(d) / "pagina.md"
            existe.write_text("conteúdo que não pode ser perdido", encoding="utf-8")
            casos = [(str(existe), "não grava por cima de arquivo que já existe"),
                     (str(pathlib.Path(d) / "nao-existe" / "r.md"), "pasta que não existe"),
                     (str(pathlib.Path(d) / "relatorio 10:30.md"), "caractere que o Windows não aceita"),
                     (str(RAIZ / "relatorio-nao-deve-existir.md"), "não grava dentro do projeto"),
                     (str(RAIZ / "conserto" / "relatorio-nao-deve-existir.md"), "não grava dentro do projeto"),
                     (str(RAIZ), "não grava dentro do projeto")]
            for alvo, msg in casos:
                with self.subTest(alvo=alvo):
                    codigo, err = saida_do_script(pt.conferir_saida, alvo)
                    self.assertEqual(codigo, 2, err)
                    self.assertIn(msg, err)
            self.assertEqual(existe.read_text(encoding="utf-8"), "conteúdo que não pode ser perdido")
            self.assertFalse((RAIZ / "relatorio-nao-deve-existir.md").exists())
            self.assertFalse((pathlib.Path(d) / "nao-existe").exists())
            # fora do projeto, arquivo novo em pasta que existe: passa
            self.assertEqual(saida_do_script(pt.conferir_saida, str(pathlib.Path(d) / "novo.md")), (None, ""))

    def test_saida_dentro_do_projeto_de_ponta_a_ponta(self):
        # roda nas cópias das pontes, num projeto de mentira: se a recusa regredir, o arquivo cai na pasta temporária
        with tempfile.TemporaryDirectory() as d:
            proj = projeto_de_mentira(d)
            ped = pathlib.Path(d) / "pedido.md"
            ped.write_text("pedido", encoding="utf-8")
            for script in ("revisor_gemini.py", "revisor_gpt.py"):
                copia = proj / "conserto" / script
                for alvo in (str(proj / "simulacao.txt"), "simulacao.txt", str(proj / "conserto" / "simulacao.txt")):
                    with self.subTest(script=script, alvo=alvo):
                        r = rodar(copia, str(ped), "--simular", "--saida", alvo, cwd=proj)
                        self.assertEqual(r.returncode, 2, r.stderr)
                        self.assertIn("não grava dentro do projeto", r.stderr)
                        self.assertNotIn("SIMULAÇÃO", r.stdout)
                        self.assertFalse((proj / "simulacao.txt").exists())
                        self.assertFalse((proj / "conserto" / "simulacao.txt").exists())
                # fora do projeto, a mesma cópia grava a simulação: a recusa acima é por causa do lugar
                fora = pathlib.Path(d) / f"simulacao-{script}.txt"
                r = rodar(copia, str(ped), "--simular", "--saida", str(fora), cwd=proj)
                self.assertEqual(r.returncode, 0, r.stderr)
                self.assertTrue(fora.is_file())

    def test_reserva_nao_toca_em_arquivo_que_ja_existe(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            alvo.write_text("arquivo de outro processo", encoding="utf-8")
            s = pt.Saida(str(alvo))
            codigo, err = saida_do_script(s.reservar)
            self.assertEqual(codigo, 2)
            self.assertIn("nada foi enviado", err)
            s.desistir()  # não apaga o que não criou
            self.assertEqual(alvo.read_text(encoding="utf-8"), "arquivo de outro processo")

    def test_reserva_e_gravacao_no_mesmo_arquivo(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            s = pt.Saida(str(alvo))
            s.reservar()
            self.assertTrue(alvo.is_file())  # o nome fica ocupado durante o envio
            with self.assertRaises(FileExistsError):
                open(alvo, "x").close()
            with contextlib.redirect_stdout(io.StringIO()) as out:
                pt.entregar("RESUMO: ok", s)
            self.assertEqual(out.getvalue(), "RESUMO: ok\n")
            self.assertEqual(alvo.read_text(encoding="utf-8"), "RESUMO: ok\n")
            s.desistir()  # depois de gravado, não apaga
            self.assertTrue(alvo.is_file())

    def test_desistir_apaga_a_reserva_vazia(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            s = pt.Saida(str(alvo))
            s.reservar()
            s.desistir()
            self.assertFalse(alvo.exists())
            s.desistir()  # duas vezes, sem erro

    def test_relatorio_e_impresso_mesmo_se_a_gravacao_falhar(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            s = pt.Saida(str(alvo))
            s.reservar()
            s.arq = _ArquivoQueNaoGrava(s.arq)
            with self.assertRaises(SystemExit) as c, contextlib.redirect_stdout(io.StringIO()) as out, \
                    contextlib.redirect_stderr(io.StringIO()) as err:
                pt.entregar("RESUMO: ok\nACHADOS", s)
            self.assertEqual(c.exception.code, 5)
            self.assertEqual(out.getvalue(), "RESUMO: ok\nACHADOS\n")  # o relatório não se perde
            self.assertIn("NÃO foi gravado no --saida", err.getvalue())
            self.assertFalse(alvo.exists())  # a reserva incompleta não fica

    def test_desistir_nao_apaga_o_arquivo_que_tomou_o_nome(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            s = pt.Saida(str(alvo))
            s.reservar()
            s.arq = _ArquivoTrocadoAoFechar(s.arq, alvo)
            with contextlib.redirect_stderr(io.StringIO()) as err:
                s.desistir()
            self.assertEqual(alvo.read_text(encoding="utf-8"), "arquivo de outro processo")
            self.assertIn("AVISO: o arquivo do --saida não foi apagado", err.getvalue())
            self.assertIn("o nome já não é o do arquivo que este script reservou", err.getvalue())
            with contextlib.redirect_stderr(io.StringIO()) as err:
                s.desistir()  # duas vezes, sem erro e sem tocar no arquivo
            self.assertEqual(err.getvalue(), "")
            self.assertEqual(alvo.read_text(encoding="utf-8"), "arquivo de outro processo")

    def test_apagar_o_reservado(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            alvo.write_text("", encoding="utf-8")
            ident = pt.identidade(os.stat(alvo))
            self.assertIsNotNone(ident)
            # sem a identidade da reserva, não apaga; com a de outro arquivo, também não
            self.assertIn("identidade", pt.apagar_o_reservado(str(alvo), None))
            outro = pathlib.Path(d) / "outro.md"
            outro.write_text("", encoding="utf-8")
            self.assertIn("outro arquivo", pt.apagar_o_reservado(str(alvo), pt.identidade(os.stat(outro))))
            self.assertTrue(alvo.is_file())
            # com a identidade certa, apaga; e o arquivo que já não existe não é erro
            self.assertIsNone(pt.apagar_o_reservado(str(alvo), ident))
            self.assertFalse(alvo.exists())
            self.assertIsNone(pt.apagar_o_reservado(str(alvo), ident))
            self.assertTrue(outro.is_file())

    def test_simulacao_que_nao_grava_sai_com_2(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "pacote.md"
            s = pt.Saida(str(alvo))
            with unittest.mock.patch.object(pt.Saida, "gravar", side_effect=OSError(28, "No space left on device")), \
                    self.assertRaises(SystemExit) as c, contextlib.redirect_stdout(io.StringIO()) as out, \
                    contextlib.redirect_stderr(io.StringIO()) as err:
                pt.entregar_simulacao("texto que seria enviado", s, "ao Google")
            self.assertEqual(c.exception.code, 2)
            self.assertEqual(out.getvalue(), "")  # sem a linha `SIMULAÇÃO: ...`, que diria que deu certo
            self.assertIn("a simulação não pôde ser gravada no --saida", err.getvalue())
            self.assertNotIn("o relatório está acima", err.getvalue())
            self.assertFalse(alvo.exists())
        self.assertIn("nunca com --simular", pt.__doc__)

    def test_relatorio_que_o_utf8_nao_grava_sai_na_saida_padrao_com_5(self):
        with tempfile.TemporaryDirectory() as d:
            alvo = pathlib.Path(d) / "relatorio.md"
            s = pt.Saida(str(alvo))
            s.reservar()
            bruto = io.BytesIO()
            saida_padrao = io.TextIOWrapper(bruto, encoding="utf-8", newline="\n")  # estrita, como a do script
            with self.assertRaises(SystemExit) as c, contextlib.redirect_stdout(saida_padrao), \
                    contextlib.redirect_stderr(io.StringIO()) as err:
                pt.entregar("RESUMO: ok \ud800\nACHADOS", s)  # substituto isolado, como o JSON do agy pode trazer
            saida_padrao.flush()
            self.assertEqual(c.exception.code, 5)
            self.assertEqual(bruto.getvalue().decode("utf-8"), "RESUMO: ok ?\nACHADOS\n")  # o relatório não se perde
            self.assertIn("NÃO foi gravado no --saida", err.getvalue())
            self.assertIn("trocado por `?`", err.getvalue())
            self.assertFalse(alvo.exists())  # a reserva incompleta não fica


if __name__ == "__main__":
    unittest.main()
