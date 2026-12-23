// Command and query buses.
export class Bus {
  #handlers = new Map();
  register(type, handler) {
    if (this.#handlers.has(type)) throw new Error(`duplicated handler: ${type}`);
    this.#handlers.set(type, handler);
    return this;
  }
  dispatch({ type, payload }) {
    const handler = this.#handlers.get(type);
    if (!handler) throw new Error(`no handler: ${type}`);
    return handler(payload);
  }
}
export const createBuses = () => ({ commands: new Bus(), queries: new Bus() });
