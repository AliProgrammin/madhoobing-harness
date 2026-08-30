/** A folder name from whatever the user typed.
 *
 *  Refusing `Igrafx-trial` and greying the Create button out taught nothing - it just read
 *  as a broken app - so the case and the spaces are fixed here and only a genuinely empty
 *  name is refused. */
export function toSlug(typed: string): string {
  return typed
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '')
}
