export function createPayoutService({ client, store }) {
  const settle = async (orderId, status) => {
    await store.update(orderId, { status });
    return { status };
  };
  return {
    async pay({ orderId, amountCents }) {
      const reference = `order-${orderId}`;
      if (!(await store.insert(orderId, { reference, amountCents, status: 'pending' }))) return { status: (await store.get(orderId)).status };
      try {
        await client.transfer({ reference, amountCents });
      } catch (error) {
        if (error.code === 'DECLINED') return settle(orderId, 'failed');
        return { status: 'pending' };
      }
      return settle(orderId, 'paid');
    },
    async reconcile(orderId) {
      const { reference, status } = await store.get(orderId);
      if (status === 'pending' && (await client.findByReference(reference))) return settle(orderId, 'paid');
      return { status };
    },
  };
}
