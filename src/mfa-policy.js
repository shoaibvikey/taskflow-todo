export const validTotp = code => /^\d{6}$/.test(code);
export function requiredMfaLevel(data) {
  return data?.nextLevel === 'aal2' && data?.currentLevel !== 'aal2';
}
