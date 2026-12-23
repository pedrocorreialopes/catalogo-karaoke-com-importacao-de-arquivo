// Catálogo: ordenação, pesquisa, filtro por inicial e paginação de 100 em 100.
const Catalogo = (() => {
  const POR_PAGINA = 100;
  const CAMPOS = ['artista', 'codigo', 'musica', 'letra']; // ordem gravada em musicas.json
  const ROTULOS = { artista: 'Artista', codigo: 'Código', musica: 'Música', letra: 'Letra' };
  const $ = (s) => document.querySelector(s);
  const comparador = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
  const normalizar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let musicas = [];
  let visiveis = CAMPOS;
  const estado = { busca: '', ordem: 'artista', dir: 1, inicial: '', pagina: 1 };

  // IndexedDB: guarda o catálogo importado neste navegador.
  function banco(modo, acao) {
    return new Promise((ok, erro) => {
      const req = indexedDB.open('karaoke', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('dados');
      req.onerror = () => erro(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('dados', modo);
        const r = acao(tx.objectStore('dados'));
        tx.oncomplete = () => { req.result.close(); ok(r.result); };
        tx.onerror = () => erro(tx.error);
      };
    });
  }

  function carregar(linhas) {
    musicas = linhas.map((l) => {
      const m = {};
      CAMPOS.forEach((c, i) => { m[c] = String(l[i] ?? ''); });
      m.indice = normalizar(CAMPOS.map((c) => m[c]).join(' '));
      return m;
    });
    visiveis = CAMPOS.filter((c) => musicas.some((m) => m[c]));
    Array.from($('#ordem').options).forEach((o) => { o.hidden = o.disabled = !visiveis.includes(o.value); });
    if (!visiveis.includes(estado.ordem)) estado.ordem = visiveis[0];
    $('#total').textContent = `${musicas.length.toLocaleString('pt-BR')} músicas`;
    $('#importar').hidden = true;
    $('#catalogo').hidden = false;
    desenhar();
  }

  // Inicial usada no índice A–Z: segue o campo de ordenação (artista quando for código).
  function inicial(m) {
    const campo = estado.ordem === 'codigo' ? 'artista' : estado.ordem;
    const c = normalizar(m[campo]).replace(/^[^a-z0-9]+/, '').charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : '#';
  }

  function botao(texto, aoClicar) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.addEventListener('click', aoClicar);
    return b;
  }

  function ordenarPor(campo) {
    estado.dir = estado.ordem === campo ? -estado.dir : 1;
    estado.ordem = campo;
    estado.pagina = 1;
    desenhar();
  }

  function irPara(pagina) {
    estado.pagina = pagina;
    desenhar();
    $('#resumo').scrollIntoView();
  }

  function desenhar() {
    const termos = normalizar(estado.busca).split(/\s+/).filter(Boolean);
    const { ordem, dir } = estado;
    const lista = musicas
      .filter((m) => (!estado.inicial || inicial(m) === estado.inicial) && termos.every((t) => m.indice.includes(t)))
      .sort((a, b) => dir * comparador.compare(a[ordem], b[ordem]) || comparador.compare(a.musica, b.musica));

    const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
    estado.pagina = Math.min(Math.max(1, estado.pagina), paginas);
    const ini = (estado.pagina - 1) * POR_PAGINA;
    const trecho = lista.slice(ini, ini + POR_PAGINA);

    $('#ordem').value = ordem;
    $('#direcao').textContent = dir === 1 ? 'A → Z' : 'Z → A';
    $('#resumo').textContent = lista.length
      ? `${ini + 1}–${ini + trecho.length} de ${lista.length.toLocaleString('pt-BR')} · página ${estado.pagina} de ${paginas}`
      : 'Nenhuma música encontrada.';

    $('#letras').replaceChildren(...['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => {
      const b = botao(l || 'Todas', () => { estado.inicial = l; estado.pagina = 1; desenhar(); });
      b.setAttribute('aria-pressed', String(estado.inicial === l));
      return b;
    }));

    const cabecalho = document.createElement('tr');
    visiveis.forEach((c) => {
      const th = document.createElement('th');
      const seta = c === ordem ? (dir === 1 ? ' ▲' : ' ▼') : '';
      th.append(botao(ROTULOS[c] + seta, () => ordenarPor(c)));
      cabecalho.append(th);
    });
    $('#lista thead').replaceChildren(cabecalho);

    $('#lista tbody').replaceChildren(...trecho.map((m) => {
      const tr = document.createElement('tr');
      visiveis.forEach((c) => {
        const td = tr.insertCell();
        td.className = `col-${c}`;
        td.textContent = m[c];
      });
      return tr;
    }));

    document.querySelectorAll('.paginacao').forEach((nav) => {
      const p = estado.pagina;
      const anterior = botao('‹ Anterior', () => irPara(p - 1));
      anterior.disabled = p === 1;
      const proxima = botao('Próxima ›', () => irPara(p + 1));
      proxima.disabled = p === paginas;
      const numeros = [...new Set([1, p - 2, p - 1, p, p + 1, p + 2, paginas])]
        .filter((n) => n >= 1 && n <= paginas)
        .map((n) => {
          const b = botao(String(n), () => irPara(n));
          if (n === p) b.setAttribute('aria-current', 'page');
          return b;
        });
      const ir = document.createElement('input');
      Object.assign(ir, { type: 'number', min: 1, max: paginas, placeholder: 'Ir para' });
      ir.setAttribute('aria-label', 'Ir para a página');
      ir.addEventListener('change', () => { if (ir.value) irPara(Number(ir.value)); });
      nav.replaceChildren(anterior, ...numeros, proxima, ir);
    });
  }

  $('#busca').addEventListener('input', (e) => { estado.busca = e.target.value; estado.inicial = ''; estado.pagina = 1; desenhar(); });
  $('#ordem').addEventListener('change', (e) => { estado.ordem = e.target.value; estado.dir = 1; estado.pagina = 1; desenhar(); });
  $('#direcao').addEventListener('click', () => { estado.dir = -estado.dir; estado.pagina = 1; desenhar(); });
  $('#outro').addEventListener('click', () => { $('#importar').hidden = false; $('#catalogo').hidden = true; });
  $('#baixar').addEventListener('click', () => {
    const dados = JSON.stringify({ musicas: musicas.map((m) => CAMPOS.map((c) => m[c])) });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dados], { type: 'application/json' }));
    a.download = 'musicas.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  async function salvar(linhas) {
    carregar(linhas);
    try {
      await banco('readwrite', (s) => s.put(linhas, 'musicas'));
    } catch (e) {
      alert('O catálogo foi criado, mas este navegador não permitiu salvá-lo. Baixe o musicas.json.');
    }
  }

  // Prioridade: importação local; depois o arquivo publicado data/musicas.json.
  async function iniciar() {
    try {
      const local = await banco('readonly', (s) => s.get('musicas'));
      if (local && local.length) return carregar(local);
    } catch (e) { console.warn('IndexedDB indisponível', e); }
    try {
      const r = await fetch('data/musicas.json');
      if (r.ok) return carregar((await r.json()).musicas);
    } catch (e) { console.warn('Sem catálogo publicado', e); }
    $('#total').textContent = 'Nenhuma lista importada ainda';
    $('#importar').hidden = false;
  }
  iniciar();

  return { salvar, CAMPOS, ROTULOS };
})();
