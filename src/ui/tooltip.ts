export interface TooltipRow {
  readonly value: string;
  readonly label: string;
}

/** Builds DOM nodes rather than HTML, because account names come from the file. */
export function tooltip(title: string, rows: readonly TooltipRow[]): HTMLElement {
  const root = document.createElement('div');
  root.append(Object.assign(document.createElement('div'), { textContent: title }));
  for (const { value, label } of rows) {
    const row = document.createElement('div');
    row.append(Object.assign(document.createElement('strong'), { textContent: value }), ` ${label}`);
    root.append(row);
  }
  return root;
}
