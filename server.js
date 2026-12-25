/**
 * BADAR TRADERS BWP — Lightweight Zero-Dependency Backend Server
 * Run: node server.js
 * Storefront: http://localhost:3000/
 * Admin Panel: http://localhost:3000/admin  (Password: Badar@1122)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || 'Badar@1122'; // Admin panel password
const ROOT_DIR = __dirname;
const DB_FILE = path.join(ROOT_DIR, 'orders.json');
const IMAGES_FILE = path.join(ROOT_DIR, 'product-images.json');
const UPLOAD_DIR = path.join(ROOT_DIR, 'uploads', 'products');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function ensureDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ nextId: 1001, orders: [] }, null, 2), 'utf8');
  }
  if (!fs.existsSync(IMAGES_FILE)) {
    fs.writeFileSync(IMAGES_FILE, JSON.stringify({ products: {} }, null, 2), 'utf8');
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function readImagesDB() {
  ensureDB();
  try {
    const raw = fs.readFileSync(IMAGES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.products !== 'object') return { products: {} };
    return parsed;
  } catch (e) {
    return { products: {} };
  }
}

function writeImagesDB(db) {
  fs.writeFileSync(IMAGES_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function readDB() {
  ensureDB();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.orders)) return { nextId: 1001, orders: [] };
    return parsed;
  } catch (e) {
    return { nextId: 1001, orders: [] };
  }
}

function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-admin-pin'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

const VALID_STATUSES = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  if (req.method === 'OPTIONS') {
    return sendJSON(res, 204, {});
  }

  // Health check
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJSON(res, 200, { ok: true, service: 'BADAR TRADERS BWP Backend' });
  }

  // Admin PIN verification
  if (pathname === '/api/admin/login' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      if (String(body.pin || '') === ADMIN_PIN) {
        return sendJSON(res, 200, { ok: true });
      }
      return sendJSON(res, 401, { ok: false, error: 'Incorrect Admin PIN' });
    } catch (e) {
      return sendJSON(res, 400, { ok: false, error: e.message });
    }
  }

  // Create new COD Order
  if (pathname === '/api/orders' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const notes = String(body.notes || '').trim();
      const items = Array.isArray(body.items) ? body.items : [];

      if (!name || !phone || !city || !address || !items.length) {
        return sendJSON(res, 400, { ok: false, error: 'All required details and at least 1 item are required.' });
      }

      const db = readDB();
      const orderId = 'BT-' + db.nextId;
      db.nextId += 1;

      const cleanItems = items.map(it => ({
        id: String(it.id || ''),
        name: String(it.name || 'Item'),
        sku: String(it.sku || ''),
        price: Number(it.price) || 0,
        qty: Math.max(1, Number(it.qty) || 1)
      }));
      const total = cleanItems.reduce((sum, it) => sum + it.price * it.qty, 0);

      const order = {
        id: orderId,
        createdAt: new Date().toISOString(),
        status: 'Pending',
        paymentMethod: 'Cash on Delivery (COD)',
        name,
        phone,
        city,
        address,
        notes,
        items: cleanItems,
        total
      };

      db.orders.unshift(order);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, order });
    } catch (e) {
      return sendJSON(res, 400, { ok: false, error: e.message });
    }
  }

  // Get Orders (Admin gets all; Customer tracks by ?q=OrderID or Phone)
  if (pathname === '/api/orders' && req.method === 'GET') {
    const db = readDB();
    const q = String(parsedUrl.query.q || '').trim().toLowerCase();
    const pin = String(req.headers['x-admin-pin'] || '');

    if (pin === ADMIN_PIN) {
      const list = q
        ? db.orders.filter(o =>
            o.id.toLowerCase().includes(q) ||
            o.name.toLowerCase().includes(q) ||
            o.phone.toLowerCase().includes(q) ||
            o.city.toLowerCase().includes(q)
          )
        : db.orders;
      return sendJSON(res, 200, { ok: true, orders: list });
    }

    if (!q) {
      return sendJSON(res, 401, { ok: false, error: 'Please enter Admin PIN or Order ID / mobile number.' });
    }

    const matches = db.orders.filter(
      o => o.id.toLowerCase() === q || o.phone.replace(/\s+/g, '') === q.replace(/\s+/g, '')
    );
    return sendJSON(res, 200, { ok: true, orders: matches });
  }

  // Update Order Status or Delete Order (Admin only)
  const orderMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
  if (orderMatch) {
    const pin = String(req.headers['x-admin-pin'] || '');
    if (pin !== ADMIN_PIN) {
      return sendJSON(res, 401, { ok: false, error: 'Unauthorized' });
    }
    const orderId = orderMatch[1];
    const db = readDB();
    const idx = db.orders.findIndex(o => o.id === orderId);
    if (idx === -1) {
      return sendJSON(res, 404, { ok: false, error: 'Order not found' });
    }

    if (req.method === 'PATCH') {
      try {
        const body = await parseBody(req);
        if (!VALID_STATUSES.includes(body.status)) {
          return sendJSON(res, 400, { ok: false, error: 'Invalid status' });
        }
        db.orders[idx].status = body.status;
        db.orders[idx].updatedAt = new Date().toISOString();
        writeDB(db);
        return sendJSON(res, 200, { ok: true, order: db.orders[idx] });
      } catch (e) {
        return sendJSON(res, 400, { ok: false, error: e.message });
      }
    }

    if (req.method === 'DELETE') {
      db.orders.splice(idx, 1);
      writeDB(db);
      return sendJSON(res, 200, { ok: true });
    }
  }

  // Product Images API
  if (pathname === '/api/products/images' && req.method === 'GET') {
    const imgDb = readImagesDB();
    return sendJSON(res, 200, { ok: true, products: imgDb.products });
  }

  const prodImgMatch = pathname.match(/^\/api\/products\/([A-Za-z0-9_-]+)\/images$/);
  if (prodImgMatch) {
    const pin = String(req.headers['x-admin-pin'] || '');
    if (pin !== ADMIN_PIN) {
      return sendJSON(res, 401, { ok: false, error: 'Unauthorized' });
    }
    const pid = prodImgMatch[1];
    const imgDb = readImagesDB();

    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        const existing = imgDb.products[pid] || { primary: '', gallery: [], source: '', note: '' };
        let uploadedUrl = '';

        if (body.upload && body.upload.dataUrl) {
          const m = String(body.upload.dataUrl).match(/^data:image\/(png|jpeg|jpg|webp|avif|gif);base64,(.+)$/i);
          if (!m) return sendJSON(res, 400, { ok: false, error: 'Invalid image format. Use PNG, JPG, WebP, or AVIF.' });
          const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
          const buf = Buffer.from(m[2], 'base64');
          const safeName = `${pid}-${Date.now()}.${ext}`;
          fs.writeFileSync(path.join(UPLOAD_DIR, safeName), buf);
          uploadedUrl = '/uploads/products/' + safeName;
        }

        const nextGallery = Array.isArray(body.gallery)
          ? body.gallery.map(u => String(u).trim()).filter(Boolean)
          : (Array.isArray(existing.gallery) ? [...existing.gallery] : []);

        if (uploadedUrl && !nextGallery.includes(uploadedUrl)) {
          nextGallery.push(uploadedUrl);
        }

        const nextPrimary = typeof body.primary === 'string'
          ? body.primary.trim()
          : (uploadedUrl || existing.primary || nextGallery[0] || '');

        imgDb.products[pid] = {
          primary: nextPrimary,
          gallery: nextGallery,
          source: typeof body.source === 'string' ? body.source.trim() : (existing.source || 'Admin Uploaded Photograph'),
          note: typeof body.note === 'string' ? body.note.trim() : (existing.note || ''),
          updatedAt: new Date().toISOString()
        };
        writeImagesDB(imgDb);
        return sendJSON(res, 200, { ok: true, productId: pid, data: imgDb.products[pid], uploadedUrl });
      } catch (e) {
        return sendJSON(res, 400, { ok: false, error: e.message });
      }
    }

    if (req.method === 'DELETE') {
      delete imgDb.products[pid];
      writeImagesDB(imgDb);
      return sendJSON(res, 200, { ok: true });
    }
  }

  // Serve static files (block sensitive server/database files)
  let filePath = pathname === '/' ? '/badar-traders-website.html' : (pathname === '/admin' ? '/admin.html' : pathname);
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const baseName = path.basename(filePath).toLowerCase();
  const blockedFiles = new Set(['server.js', 'orders.json', 'product-images.json', 'package.json', 'package-lock.json']);
  if (blockedFiles.has(baseName) || baseName.startsWith('.')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not Found');
  }
  const absPath = path.join(ROOT_DIR, filePath);

  if (!absPath.startsWith(ROOT_DIR) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not Found');
  }

  const ext = path.extname(absPath).toLowerCase();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
  if (filePath.startsWith(path.sep + 'uploads') || filePath.startsWith('/uploads')) {
    headers['Cache-Control'] = 'public, max-age=86400';
  }
  res.writeHead(200, headers);
  fs.createReadStream(absPath).pipe(res);
});

ensureDB();
server.listen(PORT, () => {
  console.log(`BADAR TRADERS BWP server running at http://localhost:${PORT}/`);
  console.log(`Admin Panel: http://localhost:${PORT}/admin`);
});
