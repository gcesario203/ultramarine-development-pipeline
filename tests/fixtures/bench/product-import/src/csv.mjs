// Cells of one line. A cell in quotes may have ; and "" stands for a quote inside it.
// ponytail: a cell with a line break inside is not supported; read the text character by character if a file has one.
const cellsOf = (line) =>
  [...`;${line}`.matchAll(/;\s*(?:"((?:[^"]|"")*)"\s*(?=;|$)|([^;]*))/g)]
    .map(([, quoted, plain]) => (quoted === undefined ? plain : quoted.replaceAll('""', '"')).trim());

// Turns the text into one { line, row } per row, using the header as keys. line is the number of the line in the file.
export function parseCsv(text) {
  const [header, ...rows] = text
    .split(/\r?\n/)
    .map((content, index) => ({ line: index + 1, content }))
    .filter(({ content }) => content.trim() !== '')
    .map(({ line, content }) => ({ line, cells: cellsOf(content) }));
  return rows.map(({ line, cells }) => ({
    line,
    row: Object.fromEntries(header.cells.map((name, i) => [name, cells[i] ?? ''])),
  }));
}
