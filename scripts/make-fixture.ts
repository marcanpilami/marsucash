/** Generates tests/fixtures/demo.gnucash: entirely fictional accounts, with amounts easy to check by hand. */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const guid = (seed: string) => createHash('md5').update(seed).digest('hex');
const cmdty = (id: string) => {
  const [space, code] = id.split(':');
  return `<cmdty:space>${space}</cmdty:space><cmdty:id>${code}</cmdty:id>`;
};
const EUR = 'CURRENCY:EUR';
const GBP = 'CURRENCY:GBP';
const AIR = 'EURONEXT:AIR';
const VOD = 'LSE:VOD';
const SCPI = 'IMMOBILIER:SCPI';

const accounts: string[] = [];
function account(name: string, type: string, commodity: string | null, parent: string | null): string {
  accounts.push(`<gnc:account version="2.0.0"><act:name>${name}</act:name><act:id type="guid">${guid(name)}</act:id>
<act:type>${type}</act:type>${commodity ? `<act:commodity>${cmdty(commodity)}</act:commodity><act:commodity-scu>100</act:commodity-scu>` : ''}
${parent ? `<act:parent type="guid">${guid(parent)}</act:parent>` : ''}</gnc:account>`);
  return name;
}
const root = account('Root Account', 'ROOT', null, null);
const actifs = account('Actifs', 'ASSET', EUR, root);
const courant = account('Compte courant', 'BANK', EUR, actifs);
const livret = account('Livret A', 'BANK', EUR, actifs);
const londres = account('Compte Londres', 'BANK', GBP, actifs);
const appart = account('Appartement', 'ASSET', EUR, actifs);
const scpi = account('SCPI Horizon', 'STOCK', SCPI, actifs);
const pea = account('PEA &amp; titres', 'ASSET', EUR, actifs);
const especes = account('Espèces PEA', 'ASSET', EUR, pea);
const airbus = account('Airbus', 'STOCK', AIR, pea);
const vodafone = account('Vodafone', 'STOCK', VOD, pea);
const dettes = account('Dettes', 'LIABILITY', EUR, root);
const emprunt = account('Emprunt immobilier', 'LIABILITY', EUR, dettes);
const revenus = account('Revenus', 'INCOME', EUR, root);
const salaire = account('Salaire', 'INCOME', EUR, revenus);
const depenses = account('Dépenses', 'EXPENSE', EUR, root);
const logement = account('Logement', 'EXPENSE', EUR, depenses);
const interets = account('Intérêts', 'EXPENSE', EUR, logement);
const energie = account('Énergie', 'EXPENSE', EUR, logement);
const alimentation = account('Alimentation', 'EXPENSE', EUR, depenses);
const courses = account('Courses', 'EXPENSE', EUR, alimentation);
const restaurant = account('Restaurant', 'EXPENSE', EUR, alimentation);
const frais = account('Frais bancaires', 'EXPENSE', EUR, depenses);
const capitaux = account('Capitaux propres', 'EQUITY', EUR, root);

const cents = (n: number) => `${Math.round(n * 100)}/100`;
type SplitSpec = [account: string, value: number, quantity?: number];

function transaction(day: string, description: string, splits: SplitSpec[], { currency = EUR, closing = false } = {}): string {
  const total = splits.reduce((t, [, v]) => t + Math.round(v * 100), 0);
  if (total !== 0) throw new Error(`Unbalanced: ${day} ${description}`);
  const id = guid(day + description);
  return `<gnc:transaction version="2.0.0"><trn:id type="guid">${id}</trn:id><trn:currency>${cmdty(currency)}</trn:currency>
<trn:date-posted><ts:date>${day} 10:59:00 +0000</ts:date></trn:date-posted><trn:date-entered><ts:date>${day} 18:00:00 +0000</ts:date></trn:date-entered>
<trn:description>${description}</trn:description>
<trn:slots>${closing ? '<slot><slot:key>book_closing</slot:key><slot:value type="integer">1</slot:value></slot>' : ''}<slot><slot:key>date-posted</slot:key><slot:value type="gdate"><gdate>${day}</gdate></slot:value></slot></trn:slots>
<trn:splits>${splits.map(([a, v, q], i) => `<trn:split><split:id type="guid">${guid(id + i)}</split:id><split:reconciled-state>n</split:reconciled-state><split:value>${cents(v)}</split:value><split:quantity>${cents(q ?? v)}</split:quantity><split:account type="guid">${guid(a)}</split:account></trn:split>`).join('\n')}</trn:splits></gnc:transaction>`;
}

const transactions: string[] = [
  transaction('2025-01-01', 'Soldes initiaux', [
    [courant, 5000], [livret, 10000], [londres, 1200, 1000], [appart, 200000], [scpi, 4000, 20], [emprunt, -150000], [capitaux, -70200],
  ]),
  transaction('2025-01-08', 'Virement PEA', [[especes, 2000], [courant, -2000]]),
  transaction('2025-01-10', 'Achat Airbus', [[airbus, 1500, 10], [frais, 5], [especes, -1505]]),
  transaction('2025-03-10', 'Achat Vodafone', [[vodafone, 80, 100], [londres, -80]], { currency: GBP }),
  transaction('2025-06-12', 'Restaurant à Londres', [[restaurant, 60, 72], [londres, -60]], { currency: GBP }),
  transaction('2025-12-31', 'Clôture 2025', [
    [salaire, 36000], [interets, -3600], [energie, -1200], [courses, -4800], [restaurant, -72], [frais, -5], [capitaux, -26323],
  ], { closing: true }),
  transaction('2026-11-18', 'Remboursement courses', [[courant, 50], [courses, -50]]),
];
for (let i = 0; i < 24; i++) {
  const month = `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
  transactions.push(
    transaction(`${month}-05`, 'Salaire', [[courant, 3000], [salaire, -3000]]),
    transaction(`${month}-10`, 'Échéance emprunt', [[emprunt, 600], [interets, 300], [courant, -900]]),
  );
  if (i === 23) break; // December 2026 is still running
  transactions.push(
    transaction(`${month}-15`, 'Supermarché', [[courses, 400], [courant, -400]]),
    transaction(`${month}-20`, 'Électricité', [[energie, 100], [courant, -100]]),
  );
}

const price = (commodity: string, currency: string, date: string, value: string) =>
  `<price><price:id type="guid">${guid(commodity + date)}</price:id><price:commodity>${cmdty(commodity)}</price:commodity><price:currency>${cmdty(currency)}</price:currency><price:time><ts:date>${date}</ts:date></price:time><price:source>user:price</price:source><price:value>${value}</price:value></price>`;
// The three ways GnuCash has written days over the years
const prices = [
  price(GBP, EUR, '2025-01-01 10:59:00 +0000', '6/5'),
  price(GBP, EUR, '2026-06-30 10:59:00 +0000', '23/20'),
  price(AIR, EUR, '2025-01-10 00:00:00 +0100', '150/1'),
  price(AIR, EUR, '2025-11-12 23:00:00 +0000', '180/1'),
  price(SCPI, EUR, '2025-01-01 10:59:00 +0000', '200/1'),
  price(SCPI, EUR, '2026-01-01 10:59:00 +0000', '210/1'),
  price(VOD, GBP, '2025-03-10 10:59:00 +0000', '4/5'),
];

const frame = (key: string, content: string) => `<slot><slot:key>${key}</slot:key><slot:value type="frame">${content}</slot:value></slot>`;
const budget = (name: string, start: string, periods: number, unit: string, mult = 1, amounts: Record<string, number[]> = {}) =>
  `<gnc:budget version="2.0.0"><bgt:id type="guid">${guid(name)}</bgt:id><bgt:name>${name}</bgt:name><bgt:num-periods>${periods}</bgt:num-periods>
<bgt:recurrence version="1.0.0"><recurrence:mult>${mult}</recurrence:mult><recurrence:period_type>${unit}</recurrence:period_type><recurrence:start><gdate>${start}</gdate></recurrence:start></bgt:recurrence>
<bgt:slots>${Object.entries(amounts).map(([name, values]) => frame(guid(name), values.map((v, i) => `<slot><slot:key>${i}</slot:key><slot:value type="numeric">${cents(v)}</slot:value></slot>`).join(''))).join('\n')}</bgt:slots></gnc:budget>`;
const monthly = (amount: number) => Array<number>(12).fill(amount);
const budgets = [
  budget('Budget 2026', '2026-01-01', 12, 'month', 1, {
    [salaire]: monthly(-3000),
    // The group includes the interest: 200 a month are left for the rest of it
    [logement]: monthly(500),
    [interets]: monthly(300),
    [alimentation]: monthly(380),
    [emprunt]: monthly(600),
    [livret]: [0, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 1000],
  }),
  budget('Essai trimestriel', '2026-07-01', 4, 'month', 3),
  budget('Essai hebdomadaire', '2026-01-05', 4, 'week'),
];
const options = frame('options', frame('Budgeting', `<slot><slot:key>Default Budget</slot:key><slot:value type="guid">${guid('Budget 2026')}</slot:value></slot>`));
const features = frame('features', '<slot><slot:key>Use natural signs in budget amounts</slot:key><slot:value type="string">Natural signs</slot:value></slot>');

const count = (type: string, n: number) => `<gnc:count-data cd:type="${type}">${n}</gnc:count-data>`;
const namespaces = ['gnc', 'act', 'book', 'cd', 'cmdty', 'price', 'slot', 'split', 'trn', 'ts', 'sx', 'bgt', 'recurrence']
  .map((n) => `xmlns:${n}="http://www.gnucash.org/XML/${n}"`).join(' ');
const template = `<gnc:template-transactions>
<gnc:account version="2.0.0"><act:name>Template Root</act:name><act:id type="guid">${guid('template')}</act:id><act:type>ROOT</act:type></gnc:account>
${transaction('2025-01-05', 'Modèle à ignorer', [[courses, 999], [courant, -999]])}
</gnc:template-transactions>`;

const xml = `<?xml version="1.0" encoding="utf-8" ?>
<gnc-v2 ${namespaces}>
${count('book', 1)}
<gnc:book version="2.0.0">
<book:id type="guid">${guid('book')}</book:id>
<book:slots>${options}${features}</book:slots>
${count('account', accounts.length)}${count('transaction', transactions.length)}${count('price', prices.length)}
<gnc:pricedb version="1">${prices.join('\n')}</gnc:pricedb>
${accounts.join('\n')}
${transactions.join('\n')}
${template}
${budgets.join('\n')}
</gnc:book>
</gnc-v2>
`;
const output = new URL('../tests/fixtures/demo.gnucash', import.meta.url);
writeFileSync(output, gzipSync(xml));
console.log(`${output.pathname}: ${accounts.length} accounts, ${transactions.length} transactions`);
