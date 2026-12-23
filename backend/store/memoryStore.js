// Same methods as mongoStore.js, kept in memory. For tests and for trying the app
// without a database (npm run dev:memory).
module.exports = function memoryStore() {
  const users = new Map();
  const sessions = new Map();
  const workspaces = new Map();
  let next = 1;
  const copy = (v) => (v ? structuredClone(v) : null);

  return {
    async createUser(email, passwordHash) {
      if ([...users.values()].some((u) => u.email === email)) return null;
      const user = { id: String(next++), email, passwordHash };
      users.set(user.id, user);
      return copy(user);
    },
    findUserByEmail: async (email) => copy([...users.values()].find((u) => u.email === email)),
    async setPassword(id, passwordHash) {
      users.get(id).passwordHash = passwordHash;
    },
    async deleteUser(id) {
      await this.removeSessions(id);
      workspaces.delete(id);
      users.delete(id);
    },
    async addSession(user, tokenHash, expiresAt) {
      sessions.set(tokenHash, { user, expiresAt });
    },
    async findUserByToken(tokenHash) {
      const session = sessions.get(tokenHash);
      return session && session.expiresAt > new Date() ? copy(users.get(session.user)) : null;
    },
    async removeSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async removeSessions(user) {
      for (const [key, s] of sessions) if (s.user === user) sessions.delete(key);
    },
    getWorkspace: async (user) => copy(workspaces.get(user)) || { rev: 0, data: null },
    async saveWorkspace(user, rev, data) {
      if ((workspaces.get(user)?.rev ?? 0) !== rev) return null;
      workspaces.set(user, { rev: rev + 1, data: copy(data) });
      return { rev: rev + 1 };
    },
    close: async () => {}
  };
};
