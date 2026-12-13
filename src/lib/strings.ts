export function safeTrim(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}
