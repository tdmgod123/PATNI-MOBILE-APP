export const STORAGE_OPTIONS = ['32 GB','64 GB','128 GB','256 GB','512 GB'];
export const normalizeStorage = value => String(value || '').trim().replace(/^(32|64|128|256|512)\s*GB$/i, '$1 GB');
