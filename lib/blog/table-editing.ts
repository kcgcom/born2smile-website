export const TABLE_MIN_COLUMNS = 2;
export const TABLE_MAX_COLUMNS = 8;
export const TABLE_MIN_ROWS = 1;
export const TABLE_MAX_ROWS = 20;

export interface TableGrid {
  headers: string[];
  rows: string[][];
}

export function updateTableHeader(grid: TableGrid, headerIdx: number, value: string): TableGrid {
  const headers = grid.headers.map((header, i) => (i === headerIdx ? value : header));
  const rows = grid.rows.map((row) => {
    if (row.length === headers.length) return row;
    return [...row, ...Array.from({ length: headers.length - row.length }, () => "")].slice(0, headers.length);
  });
  return { headers, rows };
}

export function updateTableCell(grid: TableGrid, rowIdx: number, cellIdx: number, value: string): TableGrid {
  return {
    headers: grid.headers,
    rows: grid.rows.map((row, i) => (
      i === rowIdx ? row.map((cell, j) => (j === cellIdx ? value : cell)) : row
    )),
  };
}

export function addTableColumn(grid: TableGrid): TableGrid {
  if (grid.headers.length >= TABLE_MAX_COLUMNS) return grid;
  return {
    headers: [...grid.headers, ""],
    rows: grid.rows.map((row) => [...row, ""]),
  };
}

export function removeTableColumn(grid: TableGrid, columnIdx: number): TableGrid {
  if (grid.headers.length <= TABLE_MIN_COLUMNS) return grid;
  return {
    headers: grid.headers.filter((_, i) => i !== columnIdx),
    rows: grid.rows.map((row) => row.filter((_, i) => i !== columnIdx)),
  };
}

export function addTableRow(grid: TableGrid): TableGrid {
  if (grid.rows.length >= TABLE_MAX_ROWS) return grid;
  return {
    headers: grid.headers,
    rows: [...grid.rows, Array.from({ length: grid.headers.length }, () => "")],
  };
}

export function removeTableRow(grid: TableGrid, rowIdx: number): TableGrid {
  if (grid.rows.length <= TABLE_MIN_ROWS) return grid;
  return {
    headers: grid.headers,
    rows: grid.rows.filter((_, i) => i !== rowIdx),
  };
}
