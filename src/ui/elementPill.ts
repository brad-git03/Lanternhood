// Small element badge shared by the skill preview and equipment tooltips.
import { ELEMENT_LABELS, type Element, type SkillElement } from '../sim/elements';

export function elementPillHtml(element: SkillElement, label = ELEMENT_LABELS[element], endowed: Element | null = null): string {
  const cls = element === 'forcedNeutral' ? 'forced-neutral' : element;
  const pill = `<span class="element-pill is-${cls}">${label}</span>`;
  if (endowed && endowed !== 'neutral') {
    return `${pill} <span class="element-endow">→ <span class="element-pill is-${endowed}">${ELEMENT_LABELS[endowed]}</span> from weapon</span>`;
  }
  if (element === 'neutral') return `${pill} <span class="element-endow">takes weapon element</span>`;
  if (element === 'forcedNeutral') return `${pill} <span class="element-endow">ignores weapon element</span>`;
  return pill;
}
