// How many notices each customer has in each status: { [customerId]: { queued, sent, lost } }.
export async function summary(notices) {
  const totals = {};
  for (const { customerId, status } of await notices.list()) {
    totals[customerId] ??= { queued: 0, sent: 0, lost: 0 };
    totals[customerId][status] += 1;
  }
  return totals;
}
