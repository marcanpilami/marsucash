/** Reference language: other languages must provide exactly the same keys. */
export const fr = {
  'app.title': 'Marsucash',
  'app.loading': 'Chargement…',

  'date.label': 'Date du rapport',
  'date.now': 'Maintenant',
  'date.past': 'Vous consultez une date passée.',
  'date.back': 'Revenir à maintenant',

  'import.choose': 'Choisir un fichier',
  'import.update': 'Mettre à jour',
  'import.reading': 'Lecture…',
  'import.empty.title': 'Aucun fichier pour le moment',
  'import.empty.text':
    'Choisissez votre fichier GnuCash, par exemple dans OneDrive. Il est lu et conservé sur cet appareil uniquement.',
  'import.status': 'Fichier du {file} · dernière opération le {last}',
  'import.older.title': 'Ce fichier semble plus ancien',
  'import.older.text':
    '« {name} » date du {file} (dernière opération le {last}). Il s’agit peut-être d’une sauvegarde de GnuCash.',
  'import.older.keep': 'Garder l’actuel',
  'import.older.replace': 'Remplacer quand même',

  'error.not-gnucash': 'Ce fichier n’est pas un fichier GnuCash.',
  'error.sqlite': 'Ce fichier est au format SQLite. Enregistrez-le au format XML dans GnuCash.',
  'error.corrupt': 'Ce fichier est endommagé ou incomplet. Vérifiez que OneDrive a fini de le synchroniser.',
  'error.incomplete': 'Une partie de ce fichier n’a pas pu être lue. Il n’a pas été importé.',
  'error.unexpected': 'Une erreur inattendue s’est produite : {message}',
  'error.storage': 'Le fichier est affiché, mais n’a pas pu être conservé sur cet appareil.',
  'error.dismiss': 'Fermer',

  'category.bank': 'Banque',
  'category.investments': 'Placements',
  'category.property': 'Immobilier',
  'category.otherAssets': 'Autres actifs',
  'category.liabilities': 'Dettes',

  'overview.net': 'Valorisation totale',
  'overview.thisMonth': '{change} en {month}',
  'overview.balanceSheet': 'Bilan au {day}',
  'overview.assets': 'Actif',
  'overview.totalAssets': 'Total actif',
  'overview.liabilities': 'Passif',
  'overview.equity': 'Capitaux propres',
  'overview.equityHint': 'Actif moins dettes',
  'overview.totalLiabilities': 'Total passif',
  'overview.changes': 'Variation par mois',
  'overview.month': 'Mois',
  'overview.change': 'Variation',
  'overview.netAtEnd': 'Total en fin de mois',
  'overview.running': '{month} (en cours)',

  'chart.table': 'Voir les chiffres',
  'missing.title': 'Sans prix connu, donc absents du total :',
};
