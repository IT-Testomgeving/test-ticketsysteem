const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const app = express();

// Instellingen via omgevingsvariabelen (met de oude waarden als standaard)
const PORT = Number(process.env.PORT) || 3000;
// Standaard alleen lokaal bereikbaar (achter Nginx met Basic Auth op CT 101).
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = process.env.DB_PATH || '/var/lib/ictmyday-tickets/tickets.db';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  'https://test-ticketsysteem-frontend.vercel.app,http://127.0.0.1:5173,http://localhost:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors({ origin: ALLOWED_ORIGINS }));
app.use(express.json());

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new sqlite3.Database(DB_PATH, err => {
  if (err) {
    console.error(`Kan database niet openen op ${DB_PATH}:`, err.message);
    process.exit(1);
  }
});

// Database aanmaken
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'Open',
      priority TEXT DEFAULT 'Normaal',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

// API testen
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    application: 'ICTmyday Ticketsysteem'
  });
});

// Alle tickets ophalen
app.get('/api/tickets', (req, res) => {
  db.all(
    'SELECT * FROM tickets ORDER BY id DESC',
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Databasefout' });
      res.json(rows);
    }
  );
});

// Ticket aanmaken
app.post('/api/tickets', (req, res) => {
  const { title, description, priority } = req.body;

  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Titel is verplicht' });
  }

  db.run(
    `INSERT INTO tickets (title, description, priority)
     VALUES (?, ?, ?)`,
    [
      title.trim(),
      typeof description === 'string' ? description : '',
      typeof priority === 'string' ? priority : 'Normaal'
    ],
    function(err) {
      if (err) return res.status(500).json({ error: 'Databasefout' });

      res.status(201).json({
        id: this.lastID,
        message: 'Ticket aangemaakt'
      });
    }
  );
});

// Ticketstatus aanpassen
app.patch('/api/tickets/:id/status', (req, res) => {
  const allowed = [
    'Open',
    'In behandeling',
    'Wacht op klant',
    'Opgelost',
    'Gesloten'
  ];

  const { status } = req.body;
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1 || !allowed.includes(status)) {
    return res.status(400).json({ error: 'Ongeldig ID of status' });
  }

  db.run(
    'UPDATE tickets SET status = ? WHERE id = ?',
    [status, id],
    function(err) {
      if (err) return res.status(500).json({ error: 'Databasefout' });
      if (!this.changes) return res.status(404).json({ error: 'Ticket niet gevonden' });
      res.json({ message: 'Status bijgewerkt' });
    }
  );
});

// Ticket verwijderen
app.delete('/api/tickets/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Ongeldig ID' });
  }

  db.run('DELETE FROM tickets WHERE id = ?', [id], function(err) {
    if (err) return res.status(500).json({ error: 'Databasefout' });
    if (!this.changes) return res.status(404).json({ error: 'Ticket niet gevonden' });
    res.json({ message: 'Ticket verwijderd' });
  });
});


// Bestaand ticket bewerken
app.patch('/api/tickets/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title, description, priority } = req.body || {};

  const allowedPriorities = [
    'Laag',
    'Normaal',
    'Hoog',
    'Kritiek'
  ];

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Ongeldig ticketnummer' });
  }

  if (typeof title !== 'string' || !title.trim() || title.length > 200) {
    return res.status(400).json({ error: 'Ongeldige titel' });
  }

  if (typeof description !== 'string' || description.length > 5000) {
    return res.status(400).json({ error: 'Ongeldige omschrijving' });
  }

  if (!allowedPriorities.includes(priority)) {
    return res.status(400).json({ error: 'Ongeldige prioriteit' });
  }

  db.run(
    `UPDATE tickets
     SET title = ?, description = ?, priority = ?
     WHERE id = ?`,
    [title.trim(), description, priority, id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Databasefout' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Ticket niet gevonden' });
      }

      res.json({ message: 'Ticket bijgewerkt' });
    }
  );
});

app.listen(PORT, HOST, () => {
  console.log(`ICTmyday API draait op ${HOST}:${PORT} (database: ${DB_PATH})`);
});
