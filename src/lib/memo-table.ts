type Cell = HTMLTableCellElement;
type Slot = { cell: Cell; top: number; left: number; bottom: number; right: number };

// DOM cellIndex counts elements, so it cannot locate cells below a rowSpan.
function layout(group: HTMLTableSectionElement) {
  const rows = Array.from(group.rows);
  const occupiedUntil: number[] = [];
  const slots: Slot[] = [];
  rows.forEach((row, top) => {
    let left = 0;
    for (const cell of Array.from(row.cells)) {
      while (occupiedUntil[left] > top) left++;
      const right = left + cell.colSpan;
      const bottom = Math.min(rows.length, top + (cell.rowSpan || rows.length));
      for (let col = left; col < right; col++) occupiedUntil[col] = bottom;
      slots.push({ cell, left, right, top, bottom });
      left = right;
    }
  });
  return slots;
}

export function selectedRectangle(start: Cell, end: Cell) {
  const group = start.parentElement?.parentElement;
  if (!(group instanceof HTMLTableSectionElement) || group !== end.parentElement?.parentElement) return null;
  const slots = layout(group);
  const first = slots.find(s => s.cell === start);
  const last = slots.find(s => s.cell === end);
  if (!first || !last) return null;
  const top = Math.min(first.top, last.top);
  const bottom = Math.max(first.bottom, last.bottom);
  const left = Math.min(first.left, last.left);
  const right = Math.max(first.right, last.right);
  const cells = slots.filter(s => s.top < bottom && s.bottom > top && s.left < right && s.right > left);
  // Reject a selection cutting across a previous merge or a ragged table.
  if (cells.some(s => s.top < top || s.bottom > bottom || s.left < left || s.right > right)) return null;
  const area = cells.reduce((sum, s) => sum + (s.right - s.left) * (s.bottom - s.top), 0);
  if (area !== (right - left) * (bottom - top)) return null;
  return { cells: cells.map(s => s.cell), rows: bottom - top, columns: right - left };
}

export function mergeCells(selection: NonNullable<ReturnType<typeof selectedRectangle>>) {
  const [first, ...rest] = selection.cells;
  const content = document.createDocumentFragment();
  for (const cell of selection.cells) {
    if (!cell.textContent?.trim() && !cell.querySelector('img,table,hr')) continue;
    if (content.childNodes.length) content.append(document.createElement('br'));
    content.append(...Array.from(cell.childNodes));
  }
  first.replaceChildren(content.childNodes.length ? content : document.createElement('br'));
  first.rowSpan = selection.rows;
  first.colSpan = selection.columns;
  rest.forEach(cell => cell.remove());
  return first;
}

export function splitCell(cell: Cell) {
  const group = cell.parentElement?.parentElement;
  if (!(group instanceof HTMLTableSectionElement)) return false;
  const slots = layout(group);
  const slot = slots.find(s => s.cell === cell);
  if (!slot || (cell.rowSpan === 1 && cell.colSpan === 1)) return false;
  cell.removeAttribute('rowspan');
  cell.removeAttribute('colspan');
  for (let row = slot.top; row < slot.bottom; row++) {
    const next = slots.find(s => s.top === row && s.left >= slot.right);
    for (let col = slot.left; col < slot.right; col++) {
      if (row === slot.top && col === slot.left) continue;
      const blank = document.createElement(cell.localName);
      blank.append(document.createElement('br'));
      group.rows[row].insertBefore(blank, next?.cell ?? null);
    }
  }
  return true;
}

// A cut is safe only after every vertical merge starting above it has ended.
export function tableBreaks(rowSpans: number[][]) {
  const breaks: number[] = [];
  let end = 0;
  rowSpans.forEach((spans, row) => {
    for (const span of spans) end = Math.max(end, span === 0 ? rowSpans.length : row + span);
    if (row + 1 >= end && row + 1 < rowSpans.length) breaks.push(row + 1);
  });
  return breaks;
}

export function splitMemoTable(html: string, available: number, measure: (markup: string) => number) {
  const table = new DOMParser().parseFromString(html, 'text/html').body.querySelector('table');
  if (!table || table.tBodies.length !== 1) return null;
  const rows = Array.from(table.tBodies[0].rows);
  const cuts = tableBreaks(rows.map(row => Array.from(row.cells, cell => cell.rowSpan)));
  const slice = (start: number, end: number) => {
    const copy = table.cloneNode(true) as HTMLTableElement;
    copy.tBodies[0].replaceChildren(...rows.slice(start, end).map(row => row.cloneNode(true)));
    if (start) copy.caption?.remove();
    if (end < rows.length) copy.tFoot?.remove();
    return copy.outerHTML;
  };
  let low = 0;
  let high = cuts.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (measure(slice(0, cuts[mid])) <= available) low = mid + 1;
    else high = mid - 1;
  }
  if (high < 0) return null;
  const cut = cuts[high];
  return { fitPart: slice(0, cut), overflowPart: slice(cut, rows.length) };
}
