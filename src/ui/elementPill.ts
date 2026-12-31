// Small element badge shared by the skill preview and equipment tooltips.
import { ELEMENT_LABELS, type Element, type SkillElement } from '../sim/elements';
import { elementIconUrl } from '../game/elementIcons';

export function elementLabelHtml(element: SkillElement, label = ELEMENT_LABELS[element]): string {
  return `<span class="element-label"><img class="element-icon" src="${elementIconUrl(element)}" width="16" height="16" alt="">${label}</span>`;
}

export function syncElementIcon(icon: HTMLImageElement, element?: Element): void {
  icon.hidden = element === undefined;
  if (element === undefined) return;
  const url = elementIconUrl(element);
  if (icon.getAttribute('src') !== url) icon.src = url;
  icon.alt = ELEMENT_LABELS[element];
}

export function elementPillHtml(element: SkillElement, label = ELEMENT_LABELS[element], endowed: Element | null = null): string {
  const cls = element === 'forcedNeutral' ? 'forced-neutral' : element;
  const pill = `<span class="element-pill is-${cls}">${elementLabelHtml(element, label)}</span>`;
  if (endowed && endowed !== 'neutral') {
    return `${pill} <span class="element-endow">→ <span class="element-pill is-${endowed}">${elementLabelHtml(endowed)}</span> from weapon</span>`;
  }
  if (element === 'neutral') return `${pill} <span class="element-endow">takes weapon element</span>`;
  if (element === 'forcedNeutral') return `${pill} <span class="element-endow">ignores weapon element</span>`;
  return pill;
}
