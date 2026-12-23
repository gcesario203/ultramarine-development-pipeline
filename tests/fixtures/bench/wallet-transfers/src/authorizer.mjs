// Asks the partner. Whatever is not a clear yes or no within its three seconds is 'silent'.
export const createAuthorizer = (address, limit = 3000) => async ({ sender, receiver, cents }) => {
  try {
    const url = new URL(address);
    url.search = new URLSearchParams({ sender, receiver, amount: (cents / 100).toFixed(2) });
    const response = await fetch(url, { signal: AbortSignal.timeout(limit) });
    const { authorized } = await response.json();
    if (!response.ok || typeof authorized !== 'boolean') return 'silent';
    return authorized ? 'allowed' : 'denied';
  } catch {
    return 'silent';
  }
};
