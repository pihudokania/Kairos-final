const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

const sessionSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 } // MongoDB removes it at this time
});

// minimize: false keeps empty objects, such as notes on a new account.
const workspaceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    rev: { type: Number, default: 0 },
    data: { type: Schema.Types.Mixed, default: null }
  },
  { timestamps: true, minimize: false }
);

// Named so they never mix with collections left by the old demo.
module.exports = {
  User: mongoose.model('User', userSchema, 'kairos_users'),
  Session: mongoose.model('Session', sessionSchema, 'kairos_sessions'),
  Workspace: mongoose.model('Workspace', workspaceSchema, 'kairos_workspaces')
};
