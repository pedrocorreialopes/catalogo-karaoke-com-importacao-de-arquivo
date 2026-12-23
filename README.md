# Catálogo de Karaokê

## Recursos
- Importação do PDF no navegador (PDF.js via jsDelivr), com conferência das colunas
- Classificação por Artista, Música, Código ou Letra (crescente/decrescente)
- Filtro por letra inicial (A–Z e #)
- Pesquisa sem diferenciar acentos ou maiúsculas
- Paginação de 100 em 100 registros
- Exportação e importação de `musicas.json`

## Entrada
`index.html`

## Dados
- Importação local: IndexedDB `karaoke`, store `dados`, chave `musicas` (só neste navegador)
- Publicado: `data/musicas.json` (ainda não existe), formato `{"musicas":[[artista,codigo,musica,letra]]}`
- A importação local tem prioridade sobre o arquivo publicado.

## Pendências
- Importar o PDF real e conferir colunas, inclusive nas páginas de atualizações (o leitor ainda não foi testado com ele).
- Adicionar `data/musicas.json` ao projeto para todos os visitantes verem a lista.
- Publicar o site (ainda não publicado; não há URL pública).
