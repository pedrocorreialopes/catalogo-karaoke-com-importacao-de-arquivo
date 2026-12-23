// Lê o PDF no navegador (PDF.js), detecta as colunas e gera as linhas do catálogo.
(() => {
  const $ = (s) => document.querySelector(s);
  const status = (t) => { $('#status').textContent = t; };
  let paginas = []; // [{ largura, linhas: [{ y, altura, blocos: [{x0, x1, texto}] }] }]
  let divisoes = []; // frações da largura da página

  const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const CABECALHOS = {
    ARTISTA: 'artista', CANTOR: 'artista', INTERPRETE: 'artista',
    CODIGO: 'codigo', COD: 'codigo', 'COD.': 'codigo', NUMERO: 'codigo',
    MUSICA: 'musica', TITULO: 'musica',
    LETRA: 'letra', 'INICIO DA LETRA': 'letra', TRECHO: 'letra', 'INICIO': 'letra'
  };

  // Agrupa os fragmentos de texto em linhas e blocos (células).
  function agrupar(itens) {
    const linhas = [];
    itens.filter((i) => i.str.trim())
      .map((i) => ({ x0: i.transform[4], x1: i.transform[4] + i.width, y: i.transform[5], altura: i.height || 8, texto: i.str }))
      .sort((a, b) => b.y - a.y || a.x0 - b.x0)
      .forEach((i) => {
        const ultima = linhas[linhas.length - 1];
        if (ultima && Math.abs(ultima.y - i.y) <= i.altura * 0.5) ultima.itens.push(i);
        else linhas.push({ y: i.y, altura: i.altura, itens: [i] });
      });
    return linhas.map(({ y, altura, itens: lista }) => {
      const blocos = [];
      lista.sort((a, b) => a.x0 - b.x0).forEach((i) => {
        const b = blocos[blocos.length - 1];
        const folga = b ? i.x0 - b.x1 : Infinity;
        if (folga < altura * 0.6) {
          b.texto += (folga > altura * 0.15 ? ' ' : '') + i.texto;
          b.x1 = Math.max(b.x1, i.x1);
        } else blocos.push({ x0: i.x0, x1: i.x1, texto: i.texto });
      });
      return { y, altura, blocos };
    });
  }

  // Colunas são separadas por faixas verticais quase sem texto.
  function detectarDivisoes() {
    const N = 1000;
    const cobertura = new Array(N).fill(0);
    let total = 0;
    const passo = Math.max(1, Math.floor(paginas.length / 40));
    for (let p = 0; p < paginas.length; p += passo) {
      const { largura, linhas } = paginas[p];
      linhas.filter((l) => l.blocos.length > 1).forEach((l) => {
        total++;
        l.blocos.forEach((b) => {
          const fim = Math.min(N - 1, Math.floor((b.x1 / largura) * N));
          for (let i = Math.max(0, Math.floor((b.x0 / largura) * N)); i <= fim; i++) cobertura[i]++;
        });
      });
    }
    const cheia = cobertura.map((c) => c > total * 0.03);
    const res = [];
    let inicio = -1;
    for (let i = cheia.indexOf(true); i >= 0 && i <= cheia.lastIndexOf(true); i++) {
      if (!cheia[i]) { if (inicio < 0) inicio = i; }
      else if (inicio >= 0) {
        if (i - inicio >= 5) res.push((inicio + i) / 2 / N);
        inicio = -1;
      }
    }
    return res;
  }

  const ehCabecalho = (celulas) => celulas.filter((c) => CABECALHOS[semAcento(c)]).length >= 2;

  // Converte as linhas em células, ignorando cabeçalhos/rodapés e unindo textos quebrados.
  function extrair() {
    const registros = [];
    const n = divisoes.length + 1;
    paginas.forEach(({ largura, linhas }) => {
      let anterior = null;
      linhas.forEach((l) => {
        const celulas = new Array(n).fill('');
        l.blocos.forEach((b) => {
          const centro = (b.x0 + b.x1) / 2 / largura;
          const col = divisoes.filter((d) => centro > d).length;
          celulas[col] = (celulas[col] + ' ' + b.texto).replace(/\s+/g, ' ').trim();
        });
        const junto = celulas.join(' ').trim();
        if (ehCabecalho(celulas) || /vskaraokes|^p[aá]gina \d+/i.test(junto)) { anterior = null; return; }
        const preenchidas = celulas.filter(Boolean).length;
        if (preenchidas === 1 && anterior && anterior.y - l.y < l.altura * 1.35) {
          celulas.forEach((c, i) => { if (c) anterior.celulas[i] = `${anterior.celulas[i]} ${c}`.trim(); });
          anterior.y = l.y;
        } else if (preenchidas > 1) {
          anterior = { y: l.y, celulas };
          registros.push(anterior);
        } else anterior = null;
      });
    });
    return registros.map((r) => r.celulas);
  }

  // Sugere o significado de cada coluna pelo cabeçalho e pelo conteúdo.
  function sugerir(linhas) {
    const n = divisoes.length + 1;
    const mapa = new Array(n).fill('');
    paginas.slice(0, 3).forEach(({ largura, linhas: ls }) => ls.forEach((l) => l.blocos.forEach((b) => {
      const campo = CABECALHOS[semAcento(b.texto)];
      if (!campo || mapa.includes(campo)) return;
      const col = divisoes.filter((d) => (b.x0 + b.x1) / 2 / largura > d).length;
      if (!mapa[col]) mapa[col] = campo;
    })));
    const amostra = linhas.slice(0, 500);
    for (let c = 0; c < n && !mapa.includes('codigo'); c++) {
      if (!mapa[c] && amostra.filter((l) => /^\d{3,6}$/.test(l[c])).length > amostra.length * 0.8) mapa[c] = 'codigo';
    }
    ['artista', 'musica', 'letra'].forEach((campo) => {
      const livre = mapa.indexOf('');
      if (!mapa.includes(campo) && livre >= 0) mapa[livre] = campo;
    });
    return mapa;
  }

  function mostrarPrevia() {
    const linhas = extrair();
    const mapa = sugerir(linhas);
    const tabela = $('#previa');
    tabela.replaceChildren();
    const topo = tabela.insertRow();
    mapa.forEach((campo) => {
      const sel = document.createElement('select');
      sel.add(new Option('Ignorar', ''));
      Catalogo.CAMPOS.forEach((c) => sel.add(new Option(Catalogo.ROTULOS[c], c)));
      sel.value = campo;
      topo.insertCell().append(sel);
    });
    const meio = Math.floor(linhas.length / 2);
    [...linhas.slice(0, 8), ...linhas.slice(meio, meio + 4), ...linhas.slice(-8)].forEach((l) => {
      const tr = tabela.insertRow();
      l.forEach((c) => { tr.insertCell().textContent = c; });
    });
    $('#divisoes').value = divisoes.map((d) => (d * 100).toFixed(1).replace('.', ',')).join('; ');
    $('#conferencia').hidden = false;
    status(`${linhas.length.toLocaleString('pt-BR')} registros encontrados em ${paginas.length} páginas.`);
  }

  $('#arquivo').addEventListener('change', async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    $('#conferencia').hidden = true;
    try {
      if (/\.json$/i.test(arquivo.name)) {
        const { musicas } = JSON.parse(await arquivo.text());
        if (!Array.isArray(musicas) || !musicas.length) throw new Error('JSON sem músicas');
        await Catalogo.salvar(musicas);
        return;
      }
      if (!window.pdfjsLib) throw new Error('leitor de PDF não carregou; verifique a internet');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      status('Abrindo o PDF…');
      const pdf = await pdfjsLib.getDocument({ data: await arquivo.arrayBuffer() }).promise;
      paginas = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const pagina = await pdf.getPage(p);
        const texto = await pagina.getTextContent();
        paginas.push({ largura: pagina.view[2] - pagina.view[0], linhas: agrupar(texto.items) });
        pagina.cleanup();
        status(`Lendo página ${p} de ${pdf.numPages}…`);
      }
      divisoes = detectarDivisoes();
      mostrarPrevia();
    } catch (erro) {
      console.error(erro);
      status(`Não foi possível importar: ${erro.message}`);
    }
    e.target.value = '';
  });

  $('#reanalisar').addEventListener('click', () => {
    divisoes = $('#divisoes').value.split(';')
      .map((v) => Number(v.trim().replace(',', '.')) / 100)
      .filter((v) => v > 0 && v < 1)
      .sort((a, b) => a - b);
    mostrarPrevia();
  });

  $('#confirmar').addEventListener('click', () => {
    const mapa = Array.from(document.querySelectorAll('#previa select'), (s) => s.value);
    const usados = mapa.filter(Boolean);
    if (!usados.includes('musica') || new Set(usados).size !== usados.length) {
      alert('Marque a coluna de Música e não repita o mesmo campo.');
      return;
    }
    const linhas = extrair()
      .map((l) => Catalogo.CAMPOS.map((c) => (mapa.includes(c) ? l[mapa.indexOf(c)] : '')))
      .filter((l) => l[2]);
    Catalogo.salvar(linhas);
  });
})();
