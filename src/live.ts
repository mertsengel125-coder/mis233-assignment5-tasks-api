// Arif Mert Şengel — 2024501012
export class LiveUpdates {
  #clients = new Map<number, Set<WebSocket>>();
  add(userId: number, socket: WebSocket) {
    const sockets = this.#clients.get(userId) ?? new Set<WebSocket>();
    sockets.add(socket);
    this.#clients.set(userId, sockets);
    const remove = () => {
      sockets.delete(socket);
      if (!sockets.size) this.#clients.delete(userId);
    };
    socket.addEventListener("close", remove, { once: true });
    socket.addEventListener("error", remove, { once: true });
  }
  publish(userId: number, type: string, task: unknown) {
    const message = JSON.stringify({ type, task });
    for (const socket of this.#clients.get(userId) ?? []) {
      if (socket.readyState === WebSocket.OPEN) socket.send(message);
    }
  }
  get count() {
    return [...this.#clients.values()].reduce((n, s) => n + s.size, 0);
  }
  close() {
    for (const sockets of this.#clients.values()) {
      for (const s of sockets) s.close(1001, "server shutdown");
    }
    this.#clients.clear();
  }
}
