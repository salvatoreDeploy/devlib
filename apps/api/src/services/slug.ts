const GENERATED_SLUG_MAX_LENGTH = 80;
export const SLUG_MAX_LENGTH = 100;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(title: string): string {
  const slug = title
    .normalize("NFD")
    // acentos, separados da letra pelo NFD
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, GENERATED_SLUG_MAX_LENGTH)
    .replace(/-$/, "");

  return slug || "artigo";
}

export function nextAvailableSlug(base: string, taken: string[]): string {
  const used = new Set(taken);
  let slug = base;

  for (let suffix = 2; used.has(slug); suffix++) {
    slug = `${base}-${suffix}`;
  }

  return slug;
}

export function isValidSlug(slug: string): boolean {
  return slug.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(slug);
}
