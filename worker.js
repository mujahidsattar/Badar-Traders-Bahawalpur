/**
 * BADAR TRADERS BWP — Cloudflare Worker Backend + Static Assets
 * Replaces Node.js server.js for Cloudflare Workers deployment using Workers KV (STORE_KV).
 */

const VALID_STATUSES = new Set(['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled']);
const ORDERS_KEY = 'orders_db';
const IMAGES_KEY = 'product_images_db';
const MAX_BODY_BYTES = 10 * 1024 * 1024;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-admin-pin'
};

function sendJSON(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

async function parseBody(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    throw new Error('Payload too large');
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON');
  }
}

function getAdminPin(env) {
  return String(env.ADMIN_PIN || 'Badar@1122');
}

function requireKV(env) {
  if (!env.STORE_KV) {
    throw new KVNotConfiguredError();
  }
  return env.STORE_KV;
}

class KVNotConfiguredError extends Error {
  constructor() {
    super('STORE_KV binding is not configured in Cloudflare Workers.');
  }
}

async function readOrdersDB(kv) {
  try {
    const parsed = await kv.get(ORDERS_KEY, { type: 'json' });
    if (!parsed || !Array.isArray(parsed.orders)) {
      return { nextId: 1001, orders: [] };
    }
    return {
      nextId: Number(parsed.nextId) || 1001,
      orders: parsed.orders
    };
  } catch {
    return { nextId: 1001, orders: [] };
  }
}

async function writeOrdersDB(kv, db) {
  await kv.put(ORDERS_KEY, JSON.stringify(db));
}

async function readImagesDB(kv) {
  try {
    const parsed = await kv.get(IMAGES_KEY, { type: 'json' });
    if (!parsed || typeof parsed.products !== 'object' || parsed.products === null) {
      return { products: {} };
    }
    return parsed;
  } catch {
    return { products: {} };
  }
}

async function writeImagesDB(kv, db) {
  await kv.put(IMAGES_KEY, JSON.stringify(db));
}

function base64ToUint8Array(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

const MIME_MAP = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif'
};

async function handleApi(request, env, url) {
  const pathname = url.pathname;
  const method = request.method;
  const adminPin = getAdminPin(env);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (pathname === '/api/health' && method === 'GET') {
    return sendJSON(200, {
      ok: true,
      service: 'BADAR TRADERS BWP Backend',
      runtime: 'cloudflare-workers',
      kvBound: Boolean(env.STORE_KV)
    });
  }

  if (pathname === '/api/admin/login' && method === 'POST') {
    try {
      const body = await parseBody(request);
      if (String(body.pin || '') === adminPin) {
        return sendJSON(200, { ok: true });
      }
      return sendJSON(401, { ok: false, error: 'Incorrect Admin PIN' });
    } catch (e) {
      return sendJSON(400, { ok: false, error: e.message });
    }
  }

  if (pathname === '/api/orders' && method === 'POST') {
    try {
      const kv = requireKV(env);
      const body = await parseBody(request);
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const notes = String(body.notes || '').trim();
      const items = Array.isArray(body.items) ? body.items : [];

      if (!name || !phone || !city || !address || !items.length) {
        return sendJSON(400, {
          ok: false,
          error: 'All required details and at least 1 item are required.'
        });
      }

      const db = await readOrdersDB(kv);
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
      await writeOrdersDB(kv, db);
      return sendJSON(201, { ok: true, order });
    } catch (e) {
      if (e instanceof KVNotConfiguredError) return sendJSON(503, { ok: false, error: e.message });
      return sendJSON(400, { ok: false, error: e.message });
    }
  }

  if (pathname === '/api/orders' && method === 'GET') {
    try {
      const kv = requireKV(env);
      const db = await readOrdersDB(kv);
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const pin = String(request.headers.get('x-admin-pin') || '');

      if (pin === adminPin) {
        const list = q
          ? db.orders.filter(o =>
              o.id.toLowerCase().includes(q) ||
              o.name.toLowerCase().includes(q) ||
              o.phone.toLowerCase().includes(q) ||
              o.city.toLowerCase().includes(q)
            )
          : db.orders;
        return sendJSON(200, { ok: true, orders: list });
      }

      if (!q) {
        return sendJSON(401, {
          ok: false,
          error: 'Please enter Admin PIN or Order ID / mobile number.'
        });
      }

      const normQ = q.replace(/\s+/g, '');
      const matches = db.orders.filter(
        o => o.id.toLowerCase() === q || o.phone.replace(/\s+/g, '') === normQ
      );
      return sendJSON(200, { ok: true, orders: matches });
    } catch (e) {
      if (e instanceof KVNotConfiguredError) return sendJSON(503, { ok: false, error: e.message });
      return sendJSON(500, { ok: false, error: e.message });
    }
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
  if (orderMatch) {
    const pin = String(request.headers.get('x-admin-pin') || '');
    if (pin !== adminPin) {
      return sendJSON(401, { ok: false, error: 'Unauthorized' });
    }

    try {
      const kv = requireKV(env);
      const orderId = orderMatch[1];
      const db = await readOrdersDB(kv);
      const idx = db.orders.findIndex(o => o.id === orderId);
      if (idx === -1) {
        return sendJSON(404, { ok: false, error: 'Order not found' });
      }

      if (method === 'PATCH') {
        const body = await parseBody(request);
        if (!VALID_STATUSES.has(body.status)) {
          return sendJSON(400, { ok: false, error: 'Invalid status' });
        }
        db.orders[idx].status = body.status;
        db.orders[idx].updatedAt = new Date().toISOString();
        await writeOrdersDB(kv, db);
        return sendJSON(200, { ok: true, order: db.orders[idx] });
      }

      if (method === 'DELETE') {
        db.orders.splice(idx, 1);
        await writeOrdersDB(kv, db);
        return sendJSON(200, { ok: true });
      }
    } catch (e) {
      if (e instanceof KVNotConfiguredError) return sendJSON(503, { ok: false, error: e.message });
      return sendJSON(400, { ok: false, error: e.message });
    }
  }

  if (pathname === '/api/products/images' && method === 'GET') {
    try {
      const kv = requireKV(env);
      const imgDb = await readImagesDB(kv);
      return sendJSON(200, { ok: true, products: imgDb.products });
    } catch (e) {
      if (e instanceof KVNotConfiguredError) return sendJSON(503, { ok: false, error: e.message });
      return sendJSON(500, { ok: false, error: e.message });
    }
  }

  const prodImgMatch = pathname.match(/^\/api\/products\/([A-Za-z0-9_-]+)\/images$/);
  if (prodImgMatch) {
    const pin = String(request.headers.get('x-admin-pin') || '');
    if (pin !== adminPin) {
      return sendJSON(401, { ok: false, error: 'Unauthorized' });
    }

    try {
      const kv = requireKV(env);
      const pid = prodImgMatch[1];
      const imgDb = await readImagesDB(kv);

      if (method === 'POST') {
        const body = await parseBody(request);
        const existing = imgDb.products[pid] || { primary: '', gallery: [], source: '', note: '' };
        let uploadedUrl = '';

        if (body.upload && body.upload.dataUrl) {
          const m = String(body.upload.dataUrl).match(
            /^data:image\/(png|jpeg|jpg|webp|avif|gif);base64,(.+)$/i
          );
          if (!m) {
            return sendJSON(400, {
              ok: false,
              error: 'Invalid image format. Use PNG, JPG, WebP, or AVIF.'
            });
          }
          const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
          const bytes = base64ToUint8Array(m[2]);
          const safeName = `${pid}-${Date.now()}.${ext}`;
          await kv.put(`upload:${safeName}`, bytes.buffer, {
            metadata: { contentType: MIME_MAP[ext] || 'application/octet-stream' }
          });
          uploadedUrl = '/uploads/products/' + safeName;
        }

        const nextGallery = Array.isArray(body.gallery)
          ? body.gallery.map(u => String(u).trim()).filter(Boolean)
          : Array.isArray(existing.gallery)
            ? [...existing.gallery]
            : [];

        if (uploadedUrl && !nextGallery.includes(uploadedUrl)) {
          nextGallery.push(uploadedUrl);
        }

        const nextPrimary = typeof body.primary === 'string'
          ? body.primary.trim()
          : uploadedUrl || existing.primary || nextGallery[0] || '';

        imgDb.products[pid] = {
          primary: nextPrimary,
          gallery: nextGallery,
          source: typeof body.source === 'string'
            ? body.source.trim()
            : existing.source || 'Admin Uploaded Photograph',
          note: typeof body.note === 'string' ? body.note.trim() : existing.note || '',
          updatedAt: new Date().toISOString()
        };

        await writeImagesDB(kv, imgDb);
        return sendJSON(200, {
          ok: true,
          productId: pid,
          data: imgDb.products[pid],
          uploadedUrl
        });
      }

      if (method === 'DELETE') {
        delete imgDb.products[pid];
        await writeImagesDB(kv, imgDb);
        return sendJSON(200, { ok: true });
      }
    } catch (e) {
      if (e instanceof KVNotConfiguredError) return sendJSON(503, { ok: false, error: e.message });
      return sendJSON(400, { ok: false, error: e.message });
    }
  }

  return sendJSON(404, { ok: false, error: 'API endpoint not found' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }

    if (pathname.startsWith('/uploads/products/') && request.method === 'GET') {
      const fileName = pathname.slice('/uploads/products/'.length);
      if (!fileName || fileName.includes('/') || fileName.includes('..')) {
        return new Response('Not Found', { status: 404 });
      }
      if (!env.STORE_KV) {
        return new Response('Not Found', { status: 404 });
      }
      const { value, metadata } = await env.STORE_KV.getWithMetadata(`upload:${fileName}`, {
        type: 'arrayBuffer'
      });
      if (!value) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(value, {
        status: 200,
        headers: {
          'Content-Type': (metadata && metadata.contentType) || 'application/octet-stream',
          'Cache-Control': 'public, max-age=86400'
        }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
