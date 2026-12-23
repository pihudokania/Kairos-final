// Every database query in the app lives here. memoryStore.js has the same methods.
const mongoose = require('mongoose');
const { User, Session, Workspace } = require('../models');

const plain = (user) => user && { id: String(user._id), email: user.email, passwordHash: user.passwordHash };

const store = {
  async createUser(email, passwordHash) {
    try {
      return plain(await User.create({ email, passwordHash }));
    } catch (err) {
      if (err.code === 11000) return null; // the email is taken
      throw err;
    }
  },
  findUserByEmail: async (email) => plain(await User.findOne({ email }).lean()),
  setPassword: (id, passwordHash) => User.updateOne({ _id: id }, { $set: { passwordHash } }),
  async deleteUser(id) {
    await Session.deleteMany({ user: id });
    await Workspace.deleteOne({ user: id });
    await User.deleteOne({ _id: id });
  },

  addSession: (user, tokenHash, expiresAt) => Session.create({ user, tokenHash, expiresAt }),
  async findUserByToken(tokenHash) {
    const session = await Session.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
    return session ? plain(await User.findById(session.user).lean()) : null;
  },
  removeSession: (tokenHash) => Session.deleteOne({ tokenHash }),
  removeSessions: (user) => Session.deleteMany({ user }),

  async getWorkspace(user) {
    const w = await Workspace.findOne({ user }).lean();
    return { rev: w?.rev ?? 0, data: w?.data ?? null };
  },
  async saveWorkspace(user, rev, data) {
    if (rev === 0) {
      try {
        const created = await Workspace.create({ user, rev: 1, data });
        return { rev: created.rev };
      } catch (err) {
        if (err.code === 11000) return null; // another device saved first
        throw err;
      }
    }
    const result = await Workspace.updateOne({ user, rev }, { $set: { data, rev: rev + 1 } });
    return result.matchedCount ? { rev: rev + 1 } : null;
  },
  close: () => mongoose.disconnect()
};

module.exports = {
  async connect(uri) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    await Promise.all([User.init(), Session.init(), Workspace.init()]); // builds the unique indexes
    console.log('[DB] MongoDB connected');
    return store;
  }
};
