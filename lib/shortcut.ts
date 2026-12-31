// Ctrl+<litera> (na Macu Cmd), bez innych klawiszy pomocniczych.
export function isCtrlShortcut(event: KeyboardEvent, letter: string): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === letter
  );
}
