// provider.send(number, text) delivers the message. number: '+55', area code and number.
export async function sendSms(provider, customer, text) {
  const mobile = customer.phones.find(({ kind }) => kind === 'mobile');
  if (!mobile) return { sent: false };
  await provider.send(mobile.number, text);
  return { sent: true };
}

export const glassesReady = (provider, customer) =>
  sendSms(provider, customer, `Olá, ${customer.name}! Seus óculos estão prontos.`);
