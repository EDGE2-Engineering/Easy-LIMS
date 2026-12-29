export const normalizeIsCodeItem = (item, idx = 0) => {
  if (!item) return null;
  if (typeof item === 'string') {
    const trimmed = item.trim();
    if (!trimmed) return null;
    return {
      id: `is-custom-${idx}-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      code: trimmed,
      description: '',
      key: trimmed,
      value: '',
    };
  }
  const code = String(item.code ?? item.key ?? '').trim();
  const description = String(item.description ?? item.value ?? '').trim();
  if (!code && !description) return null;
  return {
    id:
      item.id ??
      `is-${idx}-${(code || description).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`,
    code,
    description,
    key: code || description,
    value: code ? description : '',
  };
};

export const formatIsCodeLabel = (item) => {
  if (!item) return '';
  const code = String(item.code ?? item.key ?? '').trim();
  const desc = String(item.description ?? item.value ?? '').trim();
  if (code && desc) return `${code} — ${desc}`;
  return code || desc;
};
