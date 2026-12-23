// Append-only events. The projections will read them in the future.
export class EventStore {
  #database;
  constructor(database) {
    this.#database = database;
    database.exec('CREATE TABLE IF NOT EXISTS events (sequence INTEGER PRIMARY KEY, stream TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL)');
  }
  append(stream, type, payload) {
    this.#database.prepare('INSERT INTO events (stream, type, payload) VALUES (?, ?, ?)').run(stream, type, JSON.stringify(payload));
  }
}
