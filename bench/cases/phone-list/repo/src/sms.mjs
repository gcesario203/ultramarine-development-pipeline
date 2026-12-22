// provider.send(number, text) delivers the message. number: '+55', area code and number.
export async function sendSms(provider, customer, text) {
  const digits = customer.phone.replace(/\D/g, '');
  if (!digits) return { sent: false };
  await provider.send(`+55${digits}`, text);
  return { sent: true };
}

export const glassesReady = (provider, customer) =>
  sendSms(provider, customer, `Olá, ${customer.name}! Seus óculos estão prontos.`);
