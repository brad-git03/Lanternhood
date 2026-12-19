import { MAIL_CATEGORIES, MATERIAL_LABELS, type MailAttachment, type MailCategory } from '../sim/mail';
import { rewardName } from '../sim/gacha';
import './mail.css';

export function mailAttachmentLabel(reward: MailAttachment): string {
  if (reward.kind === 'marks') return 'Grave Marks';
  if (reward.kind === 'shards') return 'Soul Shards';
  if (reward.kind === 'material') return MATERIAL_LABELS[reward.id];
  return 'id' in reward ? rewardName('item', reward.id) : '';
}

export function mailTag(category: MailCategory): HTMLElement {
  const tag = document.createElement('span');
  tag.className = 'mail-tag';
  tag.dataset.category = category;
  const { icon, label } = MAIL_CATEGORIES[category];
  tag.textContent = `${icon} ${label}`;
  return tag;
}

export function mailMessage(mail: {
  category: MailCategory;
  title: string;
  body: string;
  attachments: readonly MailAttachment[];
}): HTMLElement {
  const message = document.createElement('div');
  message.className = 'mail-message';
  const title = document.createElement('h3');
  title.textContent = mail.title;
  const body = document.createElement('p');
  body.className = 'mail-body';
  body.textContent = mail.body;
  message.append(mailTag(mail.category), title, body);
  if (mail.attachments.length) {
    const rewards = document.createElement('ul');
    rewards.className = 'mail-rewards';
    rewards.setAttribute('aria-label', 'Attachments');
    for (const attachment of mail.attachments) {
      const reward = document.createElement('li');
      reward.textContent = `${attachment.qty.toLocaleString()} × ${mailAttachmentLabel(attachment)}`;
      rewards.append(reward);
    }
    message.append(rewards);
  }
  return message;
}
