import { createOrders } from './orders.mjs';
import { can } from './permissions.mjs';

// handle({ method, path, userId }) returns { status, body }.
export function createApp(database) {
  const orders = createOrders(database);
  return {
    handle({ method, path, userId }) {
      const user = database.users.find(({ id }) => id === userId);
      if (!user) return { status: 401, body: { error: 'unauthenticated' } };

      const [, resource, id, action] = path.split('/');
      const route = `${method} ${action ?? 'view'}`;
      if (resource !== 'orders' || !['GET view', 'POST ship', 'POST cancel'].includes(route)) {
        return { status: 404, body: { error: 'not_found' } };
      }
      if (!can(user, `orders:${action ?? 'view'}`)) return { status: 403, body: { error: 'forbidden' } };
      if (!id) return { status: 200, body: { orders: orders.list() } };

      const order = orders.find(id);
      if (!order) return { status: 404, body: { error: 'not_found' } };
      if (action === 'cancel') {
        if (user.role === 'manager' && order.storeId !== user.storeId) return { status: 403, body: { error: 'forbidden' } };
        if (user.role === 'manager' && order.status === 'shipped') return { status: 409, body: { error: 'shipped' } };
        if (order.status === 'cancelled') return { status: 409, body: { error: 'cancelled' } };
      }
      if (action) orders[action](order, user);
      return { status: 200, body: { order } };
    },
  };
}
