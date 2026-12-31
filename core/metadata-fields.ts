// Opis i tło to ponad 2/3 danych filmu, a widać je dopiero w oknie szczegółów —
// okno dociąga je po otwarciu (app/api/media/[id]/texts).
const DIALOG_ONLY_FIELDS = ['overview', 'description', 'backdropUrl'];

// Zapisane w bazie, ale nigdzie nie pokazywane dla pozycji z biblioteki.
const UNUSED_FIELDS = [
  'originalType',
  'voteCount',
  'rawgRating',
  'isbn',
  'language',
  'ratingsCount',
];

const HIDDEN_FIELDS = new Set([...DIALOG_ONLY_FIELDS, ...UNUSED_FIELDS]);

export function metadataForList(metadata: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(metadata).filter(([key]) => !HIDDEN_FIELDS.has(key)));
}
