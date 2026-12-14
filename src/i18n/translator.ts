export type Language = 'th' | 'en';

// API errors can arrive with the values already inserted by a server action.
function messagePatterns(messages: Record<string, string>) {
  // Only match short, prefixed messages with up to three separated values.
  // UI templates with adjacent placeholders are always formatted directly.
  return Object.entries(messages).filter(([source]) =>
    source.includes('{0}') && !source.startsWith('{') && !source.includes('}{') && !source.includes('{3}')
  ).map(([source, target]) => {
    const parts = source.split(/\{\d+\}/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { pattern: new RegExp('^' + parts.join('(.{1,512}?)') + '$'), target };
  });
}

function format(template: string, values: unknown[]) {
  return template.replace(/\{(\d+)\}/g, (token, index) => String(values[Number(index)] ?? token));
}

export function translator(language: Language, messages: Record<string, string>) {
  const patterns = messagePatterns(messages);
  function translate(text: string, ...values: unknown[]) {
    const translated = Object.hasOwn(messages, text) ? messages[text] : text;
    return values.length ? format(translated, values) : translated;
  }
  function message(text: string) {
    if (!text) return translate("เกิดข้อผิดพลาด");
    if (Object.hasOwn(messages, text)) return messages[text];
    for (const { pattern, target } of patterns) {
      const match = text.match(pattern);
      if (match) return format(target, match.slice(1));
    }
    return text;
  }
  return Object.assign(translate, { language, locale: language === 'th' ? 'th-TH' : 'en-GB', message });
}
