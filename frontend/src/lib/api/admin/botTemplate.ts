import { apiFetch } from '../client';

export type BotCodeTemplate = {
  template: string;
  updatedAt: string | null;
  defaultTemplate: string;
};

export function getBotCodeTemplate() {
  return apiFetch<{ data: BotCodeTemplate }>('/admin/bot-tokens/template');
}

export function saveBotCodeTemplate(template: string) {
  return apiFetch<{ data: BotCodeTemplate }>('/admin/bot-tokens/template', {
    method: 'PUT',
    body: JSON.stringify({ template }),
  });
}
