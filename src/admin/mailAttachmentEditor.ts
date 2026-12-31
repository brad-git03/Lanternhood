import {
  MAIL_ATTACHMENT_KINDS, MAIL_MATERIALS, MATERIAL_LABELS, MAX_MAIL_ATTACHMENTS, MAX_MAIL_QUANTITY,
  parseMailAttachments, type MailAttachment,
} from '../sim/mail';

import { RANDOM_CLASS_BOXES } from '../sim/classBoxCatalog';

export function mountMailAttachmentEditor(slots: HTMLElement, add: HTMLButtonElement, onChange = () => {}) {
  let enabled = false;

  function notifyChange() {
    add.disabled = !enabled || slots.children.length >= MAX_MAIL_ATTACHMENTS;
    onChange();
  }

  function readAttachments(): MailAttachment[] | null {
    return parseMailAttachments([...slots.children].map((row) => {
      const kind = row.querySelector<HTMLSelectElement>('select[name="kind"]')!.value;
      const qty = row.querySelector<HTMLInputElement>('input[name="qty"]')!.valueAsNumber;
      if (kind === 'marks' || kind === 'shards') return { kind, qty };
      if (kind === 'class-box') {
        const id = row.querySelector<HTMLSelectElement>('[name="boxId"]')!.value;
        return { kind: 'item', qty, id };
      }
      const id = kind === 'material'
        ? row.querySelector<HTMLSelectElement>('select[name="material"]')!.value
        : row.querySelector<HTMLInputElement>('input[name="itemId"]')!.value.trim();
      return { kind, qty, id };
    }));
  }

  function addAttachment() {
    if (add.disabled) return;
    const row = document.createElement('div');
    row.className = 'admin-mail-reward-row';
    row.innerHTML = `
      <label>Type <select name="kind" class="select">${Object.entries(MAIL_ATTACHMENT_KINDS).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}<option value="class-box">Class Box</option></select></label>
      <label>Class Box <select name="boxId" class="select">${Object.entries(RANDOM_CLASS_BOXES).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
      <label>Material <select name="material" class="select">${MAIL_MATERIALS.map((id) => `<option value="${id}">${MATERIAL_LABELS[id]}</option>`).join('')}</select></label>
      <label>Item ID <input name="itemId" class="input" maxlength="120"></label>
      <label>Quantity <input name="qty" class="input" type="number" required min="1" max="${MAX_MAIL_QUANTITY}" value="1"></label>
      <button type="button" class="btn btn-secondary">Remove</button>`;
    const kind = row.querySelector<HTMLSelectElement>('[name="kind"]')!;
    const material = row.querySelector<HTMLSelectElement>('[name="material"]')!;
    const item = row.querySelector<HTMLInputElement>('[name="itemId"]')!;
    const updateFields = () => {
      material.parentElement!.hidden = kind.value !== 'material';
      row.querySelector('[name="boxId"]')!.parentElement!.hidden = kind.value !== 'class-box';
      item.parentElement!.hidden = ['material', 'marks', 'shards', 'class-box'].includes(kind.value);
      item.required = !item.parentElement!.hidden;
    };
    kind.addEventListener('change', updateFields);
    row.querySelector('button')!.addEventListener('click', () => {
      row.remove();
      notifyChange();
      add.focus();
    });
    slots.append(row);
    updateFields();
    notifyChange();
    kind.focus();
  }

  add.addEventListener('click', addAttachment);

  return {
    read: readAttachments,
    clear() {
      slots.replaceChildren();
      notifyChange();
    },
    setEnabled(value: boolean) {
      enabled = value;
      add.disabled = !enabled || slots.children.length >= MAX_MAIL_ATTACHMENTS;
    },
  };
}
