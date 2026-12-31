// % _ \ do texto do usuário são literais no ILIKE (escape padrão do Postgres: \)
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
