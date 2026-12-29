export function assetUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}assets/${filename}`;
}
