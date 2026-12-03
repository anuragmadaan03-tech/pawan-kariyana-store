import crypto from 'crypto';
import { Router } from 'express';
import {
  type AuthedRequest,
  createSessionToken,
  hashPassword,
  logAudit,
  requireAuth,
  verifyPassword,
} from '../auth.ts';
import { db } from '../db.ts';

export const authRouter = Router();

authRouter.post('/register', (req, res) => {
  const { name, phone, email, password } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const cleanPass = String(password || '');

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (cleanPhone.length !== 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    return;
  }
  if (cleanPass.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(cleanPhone);
  if (existing) {
    res.status(409).json({ error: 'An account with this mobile number already exists. Please log in.' });
    return;
  }

  const passwordHash = hashPassword(cleanPass);
  const result = db
    .prepare(`INSERT INTO users (name, phone, email, password_hash, role) VALUES (?, ?, ?, ?, 'customer')`)
    .run(cleanName, cleanPhone, cleanEmail, passwordHash);

  const user = {
    id: Number(result.lastInsertRowid),
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    role: 'customer' as const,
  };

  const token = createSessionToken(user);
  res.status(201).json({ user, token });
});

authRouter.post('/login', (req, res) => {
  const { phone, password } = req.body || {};
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  const cleanPass = String(password || '');

  if (cleanPhone.length !== 10 || !cleanPass) {
    res.status(400).json({ error: 'Please enter your 10-digit mobile number and password.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, name, phone, email, password_hash, role FROM users WHERE phone = ? AND role = 'customer'`)
    .get(cleanPhone) as
    | { id: number; name: string; phone: string; email: string | null; password_hash: string; role: 'customer' }
    | undefined;

  if (!row || !verifyPassword(cleanPass, row.password_hash)) {
    res.status(401).json({ error: 'Invalid mobile number or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    role: 'customer' as const,
  };
  const token = createSessionToken(user);
  res.json({ user, token });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

authRouter.get('/owner/status', (_req, res) => {
  const envPasscodeConfigured = Boolean(process.env.OWNER_PASSCODE && process.env.OWNER_PASSCODE.trim());
  const ownerRow = db.prepare(`SELECT id, name, phone FROM users WHERE role = 'owner' LIMIT 1`).get() as
    | { id: number; name: string; phone: string }
    | undefined;

  res.json({
    envPasscodeConfigured,
    ownerClaimed: Boolean(ownerRow),
    setupRequired: !envPasscodeConfigured && !ownerRow,
  });
});

// First-run atomic owner setup when OWNER_PASSCODE is unset and no owner exists yet
authRouter.post('/owner/setup', (req, res) => {
  const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Owner passcode is managed via server environment configuration.' });
    return;
  }

  const { name, phone, password } = req.body || {};
  const cleanName = String(name || 'Pawan Kumar').trim();
  const cleanPhone = String(phone || '9817041116').replace(/\D/g, '').slice(-10) || '9817041116';
  const cleanPass = String(password || '');

  if (cleanPass.length < 6) {
    res.status(400).json({ error: 'Owner password must be at least 6 characters.' });
    return;
  }

  const setupTx = db.transaction(() => {
    const existing = db.prepare(`SELECT id FROM users WHERE role = 'owner' LIMIT 1`).get();
    if (existing) {
      return null;
    }
    const hash = hashPassword(cleanPass);
    const samePhone = db.prepare(`SELECT id FROM users WHERE phone = ?`).get(cleanPhone) as { id: number } | undefined;
    if (samePhone) {
      db.prepare(`UPDATE users SET name = ?, password_hash = ?, role = 'owner' WHERE id = ?`).run(
        cleanName,
        hash,
        samePhone.id
      );
      return { id: samePhone.id, name: cleanName, phone: cleanPhone, email: null, role: 'owner' as const };
    }
    const ins = db
      .prepare(`INSERT INTO users (name, phone, email, password_hash, role) VALUES (?, ?, NULL, ?, 'owner')`)
      .run(cleanName, cleanPhone, hash);
    return { id: Number(ins.lastInsertRowid), name: cleanName, phone: cleanPhone, email: null, role: 'owner' as const };
  });

  const ownerUser = setupTx();
  if (!ownerUser) {
    res.status(409).json({ error: 'Owner account has already been claimed. Please sign in.' });
    return;
  }

  logAudit('owner', ownerUser.name, 'OWNER_SETUP', 'user', ownerUser.id, 'First-run owner credentials claimed');
  const token = createSessionToken(ownerUser);
  res.status(201).json({ user: ownerUser, token });
});

authRouter.post('/owner/login', (req, res) => {
  const { password } = req.body || {};
  const cleanPass = String(password || '');
  if (!cleanPass) {
    res.status(400).json({ error: 'Please enter the owner passcode.' });
    return;
  }

  const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
  if (envPasscode) {
    const a = Buffer.from(cleanPass);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid owner passcode.' });
      return;
    }
    const ownerUser = {
      id: 0,
      name: 'Pawan Karyana Owner',
      phone: '9817041116',
      email: null,
      role: 'owner' as const,
    };
    const token = createSessionToken(ownerUser);
    logAudit('owner', ownerUser.name, 'OWNER_LOGIN', 'auth', 0, 'Owner logged in using environment passcode');
    res.json({ user: ownerUser, token });
    return;
  }

  const ownerRow = db
    .prepare(`SELECT id, name, phone, email, password_hash FROM users WHERE role = 'owner' LIMIT 1`)
    .get() as
    | { id: number; name: string; phone: string; email: string | null; password_hash: string }
    | undefined;

  if (!ownerRow) {
    res.status(404).json({ error: 'Owner account not set up yet. Complete first-run setup.' });
    return;
  }

  if (!verifyPassword(cleanPass, ownerRow.password_hash)) {
    res.status(401).json({ error: 'Invalid owner password.' });
    return;
  }

  const ownerUser = {
    id: ownerRow.id,
    name: ownerRow.name,
    phone: ownerRow.phone,
    email: ownerRow.email,
    role: 'owner' as const,
  };
  const token = createSessionToken(ownerUser);
  logAudit('owner', ownerUser.name, 'OWNER_LOGIN', 'auth', ownerRow.id, 'Owner logged in');
  res.json({ user: ownerUser, token });
});
