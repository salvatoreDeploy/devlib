// O jsdom não mede rolagem: as specs dos drawers conferem só em que área o
// elemento está. true = rola com o conteúdo; false = fica fixo no painel.
export function isInScrollArea(element: Element): boolean {
  return element.closest('[data-slot="sheet-body"]') !== null;
}
