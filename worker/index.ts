// Cloudflare Worker for Mr Bun Fast Food
// Target: mrbun.ceansystech.workers.dev
// Database: Cloudflare D1 SQLite (DB: 0b367436-034c-462f-8811-c1ac76ea2023)

export interface Env {
  DB: any;
  ASSETS?: any;
  EMAIL?: { send: (message: { to: string; from: string; subject: string; html?: string; text?: string }) => Promise<any> };
  SEND_EMAIL?: { send: (message: { to: string; from: string; subject: string; html?: string; text?: string }) => Promise<any> };
  COMPANY_NAME?: string;
  CONTACT_PHONE?: string;
  CONTACT_EMAIL?: string;
  FSSAI_LICENSE?: string;
  MSG91_AUTHKEY?: string;
  MSG91_AUTH_KEY?: string;
  MSG91_TEMPLATE_ID?: string;
  MSG91_WIDGET_ID?: string;
  MSG91_TOKEN_AUTH?: string;
  CASHFREE_APP_ID?: string;
  CASHFREE_SECRET_KEY?: string;
  AUTH_SECRET?: string;
  JWT_SECRET?: string;
  ADMIN_DEFAULT_PASSWORD?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, If-None-Match',
  'Access-Control-Expose-Headers': 'ETag',
};

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
    },
  });
}

function serveDataImageResponse(request: Request, rawImage: string | null | undefined): Response {
  const value = String(rawImage || '').trim();
  if (!value) {
    return new Response('Image not found', { status: 404, headers: CORS_HEADERS });
  }
  if (value.startsWith('data:')) {
    const commaIdx = value.indexOf(',');
    if (commaIdx === -1) {
      return new Response('Invalid image data', { status: 400, headers: CORS_HEADERS });
    }
    const header = value.slice(5, commaIdx);
    const body = value.slice(commaIdx + 1);
    const mime = header.split(';')[0] || 'image/jpeg';
    if (header.includes('base64')) {
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'public, max-age=31536000, immutable',
          ...CORS_HEADERS,
        },
      });
    }
    return new Response(decodeURIComponent(body), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...CORS_HEADERS,
      },
    });
  }
  const target =
    value.startsWith('http://') || value.startsWith('https://')
      ? value
      : new URL(value, request.url).toString();
  return new Response(null, {
    status: 302,
    headers: { Location: target, ...CORS_HEADERS },
  });
}

function toImageEndpointIfLarge(routePrefix: string, id: string, rawImage: any): string {
  const img = String(rawImage || '').trim();
  if (img.length > 8192 && img.startsWith('data:')) {
    return `${routePrefix}/${encodeURIComponent(id)}/image?v=${img.length}`;
  }
  return img;
}

// ==========================================
// CRYPTOGRAPHY & AUTHENTICATION UTILITIES
// ==========================================
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const matches = hex.match(/.{1,2}/g);
  return new Uint8Array(matches ? matches.map(byte => parseInt(byte, 16)) : []);
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeString(str: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(str));
}

function base64UrlDecodeToBytes(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) {
    b64 += '=';
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlDecodeToString(b64url: string): string {
  return new TextDecoder().decode(base64UrlDecodeToBytes(b64url));
}

// Cryptographic PBKDF2 Password Hashing (100,000 iterations SHA-256)
async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const keyBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as any,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  const hashHex = bytesToHex(new Uint8Array(keyBits));
  const saltStr = bytesToHex(salt);
  return `pbkdf2_sha256$100000$${saltStr}$${hashHex}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  // Backward compatibility with legacy plaintext passwords
  if (!storedHash.startsWith('pbkdf2_sha256$')) {
    return storedHash === password;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;
  const saltStr = parts[2];
  const expectedHash = parts[3];
  const computed = await hashPassword(password, saltStr);
  const computedHash = computed.split('$')[3];
  return computedHash === expectedHash;
}

// Signed JWT-compatible Token Generation (HMAC-SHA256)
async function generateToken(payload: any, secret: string, expiresInSeconds = 7 * 24 * 3600): Promise<string> {
  const enc = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const tokenPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds
  };

  const headerB64 = base64UrlEncodeString(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncodeString(JSON.stringify(tokenPayload));
  const dataToSign = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(dataToSign));
  const sigB64 = base64UrlEncodeBytes(new Uint8Array(sigBuffer));

  return `${dataToSign}.${sigB64}`;
}

async function verifyToken(token: string, secret: string): Promise<{ valid: boolean; payload?: any; error?: string }> {
  try {
    if (!token || typeof token !== 'string') return { valid: false, error: 'Token missing' };
    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false, error: 'Malformed token structure' };

    const [headerB64, payloadB64, sigB64] = parts;
    const dataToVerify = `${headerB64}.${payloadB64}`;

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const sigBytes = base64UrlDecodeToBytes(sigB64);
    const isValid = await crypto.subtle.verify('HMAC', key, sigBytes as any, enc.encode(dataToVerify));
    if (!isValid) {
      return { valid: false, error: 'Invalid token signature' };
    }

    const payload = JSON.parse(base64UrlDecodeToString(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return { valid: false, error: 'Token has expired' };
    }

    return { valid: true, payload };
  } catch (err: any) {
    return { valid: false, error: err.message || 'Token verification failed' };
  }
}

function getJwtSecret(env: Env): string {
  return env.AUTH_SECRET || env.JWT_SECRET || 'mrbun-secure-edge-signing-secret-2026';
}

async function getAuthUser(request: Request, env: Env): Promise<{ id: string; email: string; phone?: string; role: string; name?: string } | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  if (!token) return null;

  const result = await verifyToken(token, getJwtSecret(env));
  if (!result.valid || !result.payload) {
    return null;
  }

  return {
    id: result.payload.sub,
    email: result.payload.email,
    phone: result.payload.phone,
    role: result.payload.role,
    name: result.payload.name
  };
}

async function requireAuth(
  request: Request,
  env: Env,
  allowedRoles?: string[]
): Promise<{ user: any; response: null } | { user: null; response: Response }> {
  const user = await getAuthUser(request, env);
  if (!user) {
    return {
      user: null,
      response: jsonResponse({ success: false, error: 'Unauthorized: Valid authentication token required.' }, 401)
    };
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const role = (user.role || 'customer').toLowerCase();
    const hasRole = allowedRoles.includes(role) || role === 'admin' || role === 'owner';
    if (!hasRole) {
      return {
        user: null,
        response: jsonResponse({ success: false, error: 'Forbidden: Insufficient permissions for this action.' }, 403)
      };
    }
  }

  return { user, response: null };
}

// Default Seed Constants for D1 initialization (Sensitive tokens removed from code)
const DEFAULT_SETTINGS = {
  brandName: 'Mr Bun & Brew',
  tagline: 'Pizzas • Burgers • Mocktails',
  logoUrl: '/logo.png',
  phone: '9476088111',
  email: 'contact@mrbun.in',
  address: 'Chandra Complex, Near Kanyapuram School, Wimberlygunj, Sri Vijayapuram, A & N Islands 744206',
  aboutStory: 'With his dapper bowler hat, signature mustache, dashing red bow-tie, and enthusiastic thumbs-up, Mr Bun & Brew is the embodiment of fast food and chilled drink perfection. Coming straight out of a warm pizza box holding a fresh slice of cheese burst pizza alongside refreshing brews, he reminds us that great food and drinks should always be fun, generous, and served with a wink! Whether it\'s a quick midnight craving or a 100-guest birthday bash, Mr Bun & Brew brings the party to your table with steaming hot patties, freshly toasted sesame buns, chilled brews, and handcrafted dips.',
  aboutHeroTitle: 'Crafting Happiness in Every Bite & Sip',
  aboutHeroDescription: 'Born from a deep obsession with buttery brioche buns, molten cheese burst crusts, and ice-cold artisan mocktails & brews, Mr Bun & Brew is on a mission to elevate fast food into a culinary celebration.',
  fssaiLicense: '22926112000173',
  msg91AuthKey: '',
  msg91TemplateId: '',
  msg91WidgetId: '',
  msg91TokenAuth: '',
  orderAlertEnabled: true,
  orderAlertSound: 'classic_chime',
  orderAlertVolume: 85,
  orderAlertCustomSoundUrl: '',
  orderAlertCustomSoundName: '',
  menuSortMode: 'custom',
  menuGroupByCategory: false,
  resendApiKey: '',
  resendFromEmail: 'Mr Bun & Brew <orders@ceansys.com>',
  paymentOptions: {
    cashEnabled: true,
    cashPolicyNotice: 'Cash payment is accepted strictly BEFORE food preparation begins in kitchen.',
    upiEnabled: false,
    upiId: 'mrbun@upi',
    upiName: 'Mr Bun & Brew Central',
    cardEnabled: true,
    cardGateway: 'cashfree',
    cashfreeAppId: '',
    cashfreeSecretKey: '',
    isTestMode: false
  }
};

// Helper to ensure D1 tables exist (runs each DDL statement individually for D1 reliability)
const WORKER_TABLE_SCHEMAS: string[] = [
  `CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS store_settings (
    id TEXT PRIMARY KEY,
    brand_name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    logo_url TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT,
    about_story TEXT,
    about_hero_title TEXT,
    about_hero_description TEXT,
    fssai_license TEXT NOT NULL,
    payment_options_json TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS franchise_models (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    badge TEXT,
    area TEXT NOT NULL,
    investment TEXT NOT NULL,
    roi TEXT NOT NULL,
    description TEXT NOT NULL,
    highlights_json TEXT NOT NULL,
    order_index INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT DEFAULT '',
    tag TEXT,
    description TEXT,
    order_index INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    original_price REAL,
    is_veg INTEGER DEFAULT 1,
    spicy_level INTEGER DEFAULT 1,
    rating REAL DEFAULT 4.8,
    reviews_count INTEGER DEFAULT 12,
    image TEXT NOT NULL,
    is_popular INTEGER DEFAULT 0,
    is_new INTEGER DEFAULT 1,
    order_index INTEGER DEFAULT 0,
    tags TEXT,
    options_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS customization_presets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    options_json TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    amount REAL NOT NULL,
    expense_date TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS pending_approvals (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    submitted_by_id TEXT,
    submitted_by_name TEXT,
    submitted_by_role TEXT,
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL,
    discount_value REAL NOT NULL,
    min_order_amount REAL DEFAULT 0,
    max_discount REAL,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS outlets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    address TEXT NOT NULL,
    landmark TEXT,
    phone TEXT NOT NULL,
    timings TEXT NOT NULL,
    status TEXT NOT NULL,
    image TEXT NOT NULL,
    features_json TEXT,
    seating_capacity TEXT,
    is_flagship INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_type TEXT DEFAULT 'delivery',
    delivery_address TEXT NOT NULL,
    items_json TEXT NOT NULL,
    subtotal REAL NOT NULL,
    discount REAL DEFAULT 0,
    tax REAL NOT NULL,
    delivery_fee REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    payment_method TEXT DEFAULT 'upi',
    payment_status TEXT DEFAULT 'pending',
    order_status TEXT DEFAULT 'pending',
    order_notes TEXT,
    fssai_license TEXT DEFAULT '22926112000173',
    admin_notification_json TEXT,
    customer_confirmation_json TEXT,
    approved_at TEXT,
    approved_by TEXT,
    updated_at TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS party_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    event_type TEXT NOT NULL,
    guest_count INTEGER NOT NULL,
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL,
    venue_address TEXT NOT NULL,
    package_selected TEXT,
    customized_items_json TEXT,
    budget_estimate REAL NOT NULL,
    payment_method TEXT DEFAULT 'online',
    payment_status TEXT DEFAULT 'pending',
    special_notes TEXT,
    status TEXT DEFAULT 'pending',
    admin_notification_json TEXT,
    customer_confirmation_json TEXT,
    approved_at TEXT,
    approved_by TEXT,
    updated_at TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS party_packages (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    tagline TEXT NOT NULL,
    min_guests INTEGER DEFAULT 10,
    price REAL NOT NULL,
    price_type TEXT DEFAULT 'per_plate',
    badge TEXT,
    image TEXT NOT NULL,
    includes_json TEXT NOT NULL,
    recommended_for TEXT,
    popular_items_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password_hash TEXT NOT NULL,
    address TEXT,
    role TEXT DEFAULT 'customer',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS delivery_partners (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    aadhar_number TEXT NOT NULL,
    pan_number TEXT NOT NULL,
    aadhar_image TEXT,
    pan_image TEXT,
    photo_image TEXT,
    vehicle_number TEXT,
    payout_per_delivery REAL DEFAULT 35,
    settled_amount REAL DEFAULT 0,
    last_settled_at TEXT,
    phone_verified INTEGER DEFAULT 0,
    verification_status TEXT DEFAULT 'pending',
    verification_notes TEXT,
    is_available INTEGER DEFAULT 1,
    verified_at TEXT,
    verified_by TEXT,
    updated_at TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS franchise_applications (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    city TEXT NOT NULL,
    state TEXT,
    model_interested TEXT NOT NULL,
    investment_budget TEXT,
    has_property TEXT,
    property_area TEXT,
    prior_experience TEXT,
    status TEXT DEFAULT 'new_inquiry',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS otp_verifications (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL,
    otp TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    verified INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    sent_to_email TEXT DEFAULT 'contact@mrbun.in',
    status TEXT DEFAULT 'new',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`
];

function mapOrderRow(r: any) {
  return {
    id: r.id,
    userId: r.user_id,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    customerPhone: r.customer_phone,
    deliveryType: r.delivery_type,
    deliveryAddress: r.delivery_address,
    deliveryLat: r.delivery_lat !== null && r.delivery_lat !== undefined ? Number(r.delivery_lat) : undefined,
    deliveryLng: r.delivery_lng !== null && r.delivery_lng !== undefined ? Number(r.delivery_lng) : undefined,
    assignedPartnerId: r.assigned_partner_id || undefined,
    assignedPartnerName: r.assigned_partner_name || undefined,
    assignedPartnerPhone: r.assigned_partner_phone || undefined,
    assignedAt: r.assigned_at || undefined,
    items: r.items_json ? JSON.parse(r.items_json) : [],
    subtotal: r.subtotal,
    discount: r.discount,
    tax: r.tax,
    deliveryFee: r.delivery_fee,
    totalAmount: r.total_amount,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    orderStatus: r.order_status,
    orderNotes: r.order_notes,
    fssaiLicense: r.fssai_license || '22926112000173',
    adminNotification: r.admin_notification_json ? JSON.parse(r.admin_notification_json) : undefined,
    customerConfirmation: r.customer_confirmation_json ? JSON.parse(r.customer_confirmation_json) : undefined,
    approvedAt: r.approved_at,
    approvedBy: r.approved_by,
    createdAt: r.created_at,
  };
}

let tablesEnsuredInIsolate = false;
let ensureTablesInFlight: Promise<void> | null = null;

async function ensureTables(db: any) {
  if (!db || tablesEnsuredInIsolate) return;
  if (ensureTablesInFlight) {
    await ensureTablesInFlight;
    return;
  }
  ensureTablesInFlight = (async () => {
  try {
    for (const stmt of WORKER_TABLE_SCHEMAS) {
      try {
        await db.prepare(stmt).run();
      } catch (stmtErr) {
        console.error('Error creating table:', stmtErr);
      }
    }

    // Safe column migrations for existing tables
    const alterStatements = [
      'ALTER TABLE store_settings ADD COLUMN address TEXT',
      'ALTER TABLE store_settings ADD COLUMN about_story TEXT',
      'ALTER TABLE store_settings ADD COLUMN about_hero_title TEXT',
      'ALTER TABLE store_settings ADD COLUMN about_hero_description TEXT',
      'ALTER TABLE store_settings ADD COLUMN msg91_auth_key TEXT',
      'ALTER TABLE store_settings ADD COLUMN msg91_template_id TEXT',
      'ALTER TABLE store_settings ADD COLUMN msg91_widget_id TEXT',
      'ALTER TABLE store_settings ADD COLUMN msg91_token_auth TEXT',
      'ALTER TABLE store_settings ADD COLUMN require_otp_verification INTEGER DEFAULT 1',
      'ALTER TABLE store_settings ADD COLUMN menu_sort_mode TEXT DEFAULT "custom"',
      'ALTER TABLE store_settings ADD COLUMN menu_group_by_category INTEGER DEFAULT 0',
      'ALTER TABLE store_settings ADD COLUMN order_alert_enabled INTEGER DEFAULT 1',
      'ALTER TABLE store_settings ADD COLUMN order_alert_sound TEXT DEFAULT "classic_chime"',
      'ALTER TABLE store_settings ADD COLUMN order_alert_volume INTEGER DEFAULT 85',
      'ALTER TABLE store_settings ADD COLUMN order_alert_custom_sound_url TEXT',
      'ALTER TABLE store_settings ADD COLUMN order_alert_custom_sound_name TEXT',
      'ALTER TABLE store_settings ADD COLUMN resend_api_key TEXT',
      'ALTER TABLE store_settings ADD COLUMN resend_from_email TEXT',
      'ALTER TABLE party_orders ADD COLUMN customer_confirmation_json TEXT',
      'ALTER TABLE party_orders ADD COLUMN approved_at TEXT',
      'ALTER TABLE party_orders ADD COLUMN approved_by TEXT',
      'ALTER TABLE orders ADD COLUMN updated_at TEXT',
      'ALTER TABLE orders ADD COLUMN delivery_lat REAL',
      'ALTER TABLE orders ADD COLUMN delivery_lng REAL',
      'ALTER TABLE orders ADD COLUMN assigned_partner_id TEXT',
      'ALTER TABLE orders ADD COLUMN assigned_partner_name TEXT',
      'ALTER TABLE orders ADD COLUMN assigned_partner_phone TEXT',
      'ALTER TABLE orders ADD COLUMN assigned_at TEXT',
      'CREATE INDEX IF NOT EXISTS idx_orders_customer_lookup ON orders(customer_email, customer_phone, user_id, created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_orders_assigned_partner ON orders(assigned_partner_id, created_at DESC)',
      'ALTER TABLE delivery_partners ADD COLUMN photo_image TEXT',
      'ALTER TABLE delivery_partners ADD COLUMN payout_per_delivery REAL DEFAULT 35',
      'ALTER TABLE delivery_partners ADD COLUMN settled_amount REAL DEFAULT 0',
      'ALTER TABLE delivery_partners ADD COLUMN last_settled_at TEXT',
      'ALTER TABLE offers ADD COLUMN offer_scope TEXT DEFAULT "cafe"',
      'ALTER TABLE offers ADD COLUMN target_category TEXT DEFAULT "all"',
      'ALTER TABLE offers ADD COLUMN applicable_order_type TEXT DEFAULT "all"',
      'CREATE INDEX IF NOT EXISTS idx_delivery_partners_status ON delivery_partners(verification_status, is_available, created_at DESC)',
      'ALTER TABLE products ADD COLUMN order_index INTEGER DEFAULT 0',
      'ALTER TABLE users ADD COLUMN avatar_url TEXT',
      'ALTER TABLE users ADD COLUMN assigned_outlet TEXT',
      'ALTER TABLE users ADD COLUMN status TEXT DEFAULT "active"',
      "UPDATE store_settings SET brand_name = 'Mr Bun & Brew' WHERE id = 'default' AND brand_name = 'Mr Bun'",
    ];
    for (const sql of alterStatements) {
      try {
        await db.prepare(sql).run();
      } catch {}
    }

    // Seed master administrator account if it does not exist (with PBKDF2 hashed password)
    try {
      const existingAdmin: any = await db.prepare('SELECT id, password_hash FROM users WHERE id = "usr-admin" LIMIT 1').first();
      if (!existingAdmin) {
        const defaultAdminPassword = 'admin123';
        const hashedPassword = await hashPassword(defaultAdminPassword);
        await db.prepare(`
          INSERT INTO users (id, name, email, phone, password_hash, role, address, assigned_outlet, status)
          VALUES ('usr-admin', 'Mr Bun Master Admin', 'admin@mrbun.in', '9476088111', ?, 'admin', 'Central Kitchen & HQ', 'All Outlets', 'active')
        `).bind(hashedPassword).run();
      } else if (existingAdmin.password_hash === 'admin123' || !existingAdmin.password_hash.startsWith('pbkdf2_sha256$')) {
        // Transparent migration: Rehash legacy plaintext password to PBKDF2-SHA256
        const upgradedHash = await hashPassword(existingAdmin.password_hash);
        await db.prepare('UPDATE users SET password_hash = ? WHERE id = "usr-admin"').bind(upgradedHash).run();
      }
    } catch {}
    tablesEnsuredInIsolate = true;
  } catch (e) {
    console.error('Error ensuring tables:', e);
  } finally {
    ensureTablesInFlight = null;
  }
  })();
  await ensureTablesInFlight;
}

async function sendMsg91OrderSms(env: Env, phone: string, orderId: string, amount: number | string, statusText: string) {
  try {
    const cleanDigits = String(phone || '').replace(/\D/g, '').slice(-10);
    if (cleanDigits.length !== 10) return;

    let authKey = env.MSG91_AUTH_KEY || '';
    let templateId = env.MSG91_TEMPLATE_ID || '';
    if (env.DB) {
      const row: any = await env.DB.prepare('SELECT msg91_auth_key, msg91_template_id FROM store_settings WHERE id = "default" LIMIT 1').first();
      if (row?.msg91_auth_key) authKey = row.msg91_auth_key;
      if (row?.msg91_template_id) templateId = row.msg91_template_id;
    }
    if (!authKey || !templateId) return;

    await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'authkey': authKey
      },
      body: JSON.stringify({
        template_id: templateId,
        short_url: '0',
        recipients: [
          {
            mobiles: `91${cleanDigits}`,
            order_id: orderId,
            amount: String(amount),
            status: statusText
          }
        ]
      })
    });
  } catch (err) {
    console.warn('MSG91 SMS dispatch notice:', err);
  }
}

interface EmailSendResult {
  sent: boolean;
  provider?: string;
  messageId?: string;
  error?: string;
}

function escapeEmailHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendTransactionalEmail(
  env: Env,
  params: {
    to: string;
    subject: string;
    html: string;
    text: string;
    apiKeyOverride?: string;
    fromOverride?: string;
  }
): Promise<EmailSendResult> {
  const toEmail = String(params.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    return { sent: false, error: 'Invalid or missing customer email address' };
  }

  const rawFromSetting = (params.fromOverride || env.RESEND_FROM || '').trim();
  let apiKey = (params.apiKeyOverride || env.RESEND_API_KEY || '').trim();
  let fromEmail = rawFromSetting;
  let brandName = env.COMPANY_NAME || 'Mr Bun & Brew';
  let replyToEmail = env.CONTACT_EMAIL || 'contact@mrbun.in';

  if (env.DB) {
    try {
      const row: any = await env.DB.prepare(
        'SELECT brand_name, email, resend_api_key, resend_from_email FROM store_settings WHERE id = "default" LIMIT 1'
      ).first();
      if (row?.brand_name) brandName = row.brand_name;
      if (row?.email) replyToEmail = row.email;
      if (!apiKey && row?.resend_api_key) apiKey = String(row.resend_api_key).trim();
      if (!fromEmail && row?.resend_from_email) fromEmail = String(row.resend_from_email).trim();
    } catch {}
  }

  const finalFrom = fromEmail || `${brandName} <welcome@ceansys.com>`;
  // Extract bare email address for native Cloudflare Email Sending binding
  const angleMatch = finalFrom.match(/<([^>]+)>/);
  const bareFromEmail = (angleMatch ? angleMatch[1] : finalFrom).trim();

  let lastError: string | undefined;

  // 1. Primary: Native Cloudflare Email Sending Service (env.EMAIL / env.SEND_EMAIL)
  const emailBinding = env.EMAIL || env.SEND_EMAIL;
  if (emailBinding && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bareFromEmail)) {
    try {
      const cfResponse = await emailBinding.send({
        to: toEmail,
        from: bareFromEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      const messageId =
        cfResponse && typeof cfResponse === 'object' && 'messageId' in cfResponse
          ? cfResponse.messageId
          : undefined;
      return {
        sent: true,
        provider: 'cloudflare-email',
        messageId,
      };
    } catch (cfErr: any) {
      lastError = cfErr?.message || String(cfErr);
      console.error('Cloudflare EMAIL binding send error:', lastError);
    }
  }

  // 2. Fallback: Resend HTTP API (only if Cloudflare EMAIL binding is unavailable or errored)
  if (!apiKey) {
    return {
      sent: false,
      error:
        lastError ||
        'Cloudflare Email Sending binding (EMAIL) is not active in this environment and no Resend fallback key is set.',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: finalFrom,
        to: [toEmail],
        reply_to: replyToEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        provider: 'resend',
        error: `${lastError ? `CF Email: ${lastError} | ` : ''}Resend HTTP ${res.status}: ${errText.slice(0, 180)}`,
      };
    }

    const resData: any = await res.json().catch(() => ({}));
    return {
      sent: true,
      provider: 'resend',
      messageId: resData?.id,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: 'resend',
      error: err?.message || lastError || 'Network error sending email',
    };
  }
}

function buildOrderDecisionEmail(opts: {
  decision: 'accepted' | 'rejected';
  kind: 'food_order' | 'party_booking';
  id: string;
  customerName: string;
  amount: number;
  summaryLine: string;
  addressLine: string;
  paymentNote: string;
  isPaidRefund?: boolean;
  brandName?: string;
  helpline?: string;
}) {
  const brand = opts.brandName || 'Mr Bun & Brew';
  const helpline = opts.helpline || '9476088111';
  const isAccepted = opts.decision === 'accepted';
  const isParty = opts.kind === 'party_booking';
  const kindLabel = isParty ? 'Party & Catering Booking' : 'Food Order';

  const subject = isAccepted
    ? `✅ ${kindLabel} #${opts.id} Confirmed | ${brand}`
    : `❌ ${kindLabel} #${opts.id} Declined | ${brand}`;

  const headline = isAccepted
    ? isParty
      ? 'Your Party Booking Is Approved!'
      : 'Your Order Has Been Accepted!'
    : isParty
    ? 'Party Booking Request Could Not Be Accepted'
    : 'Your Order Could Not Be Accepted';

  const statusText = isAccepted
    ? isParty
      ? `Great news! Our owner/catering desk has approved your booking #${opts.id} and reserved your event slot.`
      : `Great news! Our kitchen owner has accepted order #${opts.id} and started preparing your meal.`
    : opts.isPaidRefund
    ? `We are sorry—your ${kindLabel.toLowerCase()} #${opts.id} was declined by our kitchen desk. Since payment was completed, a full refund of ₹${opts.amount} will be processed back to your original payment method within 6 working days.`
    : `We are sorry—our kitchen is unable to fulfill your ${kindLabel.toLowerCase()} #${opts.id} at this moment.`;

  const accentColor = isAccepted ? '#059669' : '#dc2626';
  const bgBadge = isAccepted ? '#ecfdf5' : '#fef2f2';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #fffdf7; border: 1px solid #fde68a; border-radius: 16px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #b45309, #dc2626); padding: 20px 24px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 800;">${escapeEmailHtml(brand)}</h1>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Freshly Baked Pizzas, Smash Burgers &amp; Party Catering</p>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <div style="display: inline-block; background: ${bgBadge}; color: ${accentColor}; border: 1px solid ${accentColor}; border-radius: 999px; padding: 4px 12px; font-size: 12px; font-weight: 800; margin-bottom: 12px;">
          ${isAccepted ? 'CONFIRMED' : 'REJECTED / DECLINED'} • #${escapeEmailHtml(opts.id)}
        </div>
        <h2 style="margin: 0 0 10px; font-size: 18px; color: #0f172a;">${escapeEmailHtml(headline)}</h2>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #334155;">
          Hi <strong>${escapeEmailHtml(opts.customerName)}</strong>,<br/><br/>
          ${escapeEmailHtml(statusText)}
        </p>
        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; font-size: 13px; line-height: 1.6;">
          <div><strong>Reference ID:</strong> #${escapeEmailHtml(opts.id)}</div>
          <div><strong>Details:</strong> ${escapeEmailHtml(opts.summaryLine)}</div>
          <div><strong>Location / Venue:</strong> ${escapeEmailHtml(opts.addressLine)}</div>
          <div><strong>Total Amount:</strong> ₹${escapeEmailHtml(opts.amount)} (${escapeEmailHtml(opts.paymentNote)})</div>
        </div>
        <p style="margin: 18px 0 0; font-size: 12px; color: #64748b;">
          Need help or want to modify your request? Call us on <strong>${escapeEmailHtml(helpline)}</strong>.
        </p>
      </div>
    </div>
  `.trim();

  const text = `${brand} — ${headline}\n\nHi ${opts.customerName},\n\n${statusText}\n\nReference ID: #${opts.id}\nDetails: ${opts.summaryLine}\nLocation: ${opts.addressLine}\nTotal: ₹${opts.amount} (${opts.paymentNote})\n\nHelpline: ${helpline}`;

  return { subject, html, text };
}

export default {
  async fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    const url = new URL(request.url);
    const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname.endsWith('.local');

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 0. AUTO-DETECT LOCATION PIN CODE FROM CLOUDFLARE EDGE METADATA
    if (url.pathname === '/api/location/detect' && request.method === 'GET') {
      const cf = (request as any).cf || {};
      return jsonResponse({
        success: true,
        pincode: cf.postalCode ? String(cf.postalCode).replace(/\s+/g, '').replace(/\D/g, '').slice(0, 6) : '',
        city: cf.city ? String(cf.city) : '',
        region: cf.region ? String(cf.region) : '',
        country: cf.country ? String(cf.country) : '',
      });
    }

    // 0b. SERVER-SIDE GPS REVERSE GEOCODING (Bypasses browser Nominatim blocks & resolves island/rural pin codes)
    if (url.pathname === '/api/location/reverse' && request.method === 'GET') {
      try {
        const lat = Number(url.searchParams.get('lat'));
        const lon = Number(url.searchParams.get('lon'));
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          return jsonResponse({ success: false, error: 'Valid lat and lon are required.' }, 400);
        }

        const extractPin = (raw?: any): string => {
          if (!raw) return '';
          const normalized = String(raw).replace(/(\d{3})\s+(\d{3})/g, '$1$2');
          const m = normalized.match(/\b([1-9]\d{5})\b/);
          return m ? m[1] : '';
        };

        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
          lat
        )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
        const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lon)}&zoom=16&addressdetails=1`;

        const [bdcRes, nomRes] = await Promise.allSettled([
          fetch(bdcUrl).then((r) => (r.ok ? r.json() : null)),
          fetch(nomUrl, {
            headers: {
              'User-Agent': 'MrBunAndBrew/1.0 (contact@mrbun.in)',
              'Accept-Language': 'en',
            },
          }).then((r) => (r.ok ? r.json() : null)),
        ]);

        const bdc: any = bdcRes.status === 'fulfilled' ? bdcRes.value : null;
        const nom: any = nomRes.status === 'fulfilled' ? nomRes.value : null;
        const addr: any = nom?.address || {};

        let pincode =
          extractPin(addr.postcode) ||
          extractPin(bdc?.postcode) ||
          extractPin(nom?.display_name);

        const area =
          addr.suburb ||
          addr.neighbourhood ||
          addr.village ||
          addr.hamlet ||
          bdc?.locality ||
          addr.town ||
          addr.city_district ||
          '';
        const city =
          addr.city ||
          addr.town ||
          bdc?.city ||
          addr.state_district ||
          bdc?.locality ||
          '';
        const state = addr.state || bdc?.principalSubdivision || '';

        // Smart fallback: match locality/display_name against D1 active delivery_zones area names
        if (!pincode && env.DB) {
          try {
            await ensureTables(env.DB);
            const { results } = await env.DB.prepare(
              'SELECT pincode, area_name FROM delivery_zones WHERE is_active != 0'
            ).all();
            const searchBlob = `${area} ${city} ${nom?.display_name || ''}`.toLowerCase();
            if (Array.isArray(results)) {
              for (const z of results as any[]) {
                const areaTokens = String(z.area_name || '')
                  .toLowerCase()
                  .split(/[,/()]+/)
                  .map((t) => t.trim())
                  .filter((t) => t.length >= 4);
                if (areaTokens.some((token) => searchBlob.includes(token))) {
                  pincode = extractPin(z.pincode);
                  break;
                }
              }
            }
          } catch {}
        }

        // Last resort: Cloudflare edge postalCode
        if (!pincode) {
          const cf = (request as any).cf || {};
          pincode = extractPin(cf.postalCode);
        }

        const addressParts = [area, city && city !== area ? city : '', state]
          .filter(Boolean)
          .join(', ');
        const formattedAddress = addressParts
          ? `${addressParts}${pincode ? ` - ${pincode}` : ''}`
          : pincode || '';

        return jsonResponse({
          success: true,
          pincode,
          area: area || city || '',
          city: city || area || '',
          state,
          formattedAddress,
        });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 0. Health check endpoint
    if (url.pathname === '/api/health') {
      return jsonResponse({
        status: 'online',
        service: 'Mr Bun Cloudflare D1 Integrated Worker',
        subdomain: 'mrbun.ceansystech.workers.dev',
        fssai: '22926112000173',
        phone: '9476088111',
        email: 'contact@mrbun.in',
        database: 'Cloudflare D1 SQLite (mrbun-db: 0b367436-034c-462f-8811-c1ac76ea2023)',
        timestamp: new Date().toISOString()
      });
    }

    // CASHFREE PAYMENT GATEWAY INTEGRATION
    // 1. Create Cashfree Order & Generate payment_session_id
    if (url.pathname === '/api/payments/cashfree/create-order' && request.method === 'POST') {
      try {
        await ensureTables(env.DB);
        const body: any = await request.json();
        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        let paymentOptions: any = {};
        try {
          paymentOptions = JSON.parse(currentSettings.payment_options_json || '{}');
        } catch {}

        const appId = String(paymentOptions.cashfreeAppId || env.CASHFREE_APP_ID || '').trim();
        const secretKey = String(paymentOptions.cashfreeSecretKey || env.CASHFREE_SECRET_KEY || '').trim();
        const isTestMode = secretKey.includes('_test_')
          ? true
          : secretKey.includes('_prod_')
            ? false
            : paymentOptions.isTestMode === true;

        if (!appId || !secretKey) {
          return jsonResponse({
            success: false,
            error: 'Cashfree credentials not configured. Please set them in Admin Portal -> Payment Options.'
          }, 400);
        }

        const orderId = String(body.orderId || ('ORD-' + Math.floor(10000 + Math.random() * 90000))).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 45);
        const orderAmount = Number(Number(body.orderAmount || 0).toFixed(2));
        if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
          return jsonResponse({ success: false, error: 'Order amount must be greater than 0.' }, 400);
        }

        const rawDigits = String(body.customerPhone || '9476088111').replace(/\D/g, '');
        const customerPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : '9476088111';
        const customerName = String(body.customerName || 'Mr Bun & Brew Customer').trim().slice(0, 100) || 'Mr Bun & Brew Customer';
        const rawEmail = String(body.customerEmail || '').trim();
        const customerEmail = rawEmail.includes('@') ? rawEmail : `${customerPhone}@mrbun.in`;
        const customerId = String(body.userId || `cust_${customerPhone}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || `cust_${customerPhone}`;

        const returnOrigin = (!isTestMode && !url.origin.startsWith('https://'))
          ? `https://${env.WORKERS_DEV_DOMAIN || 'mrbun.ceansystech.workers.dev'}`
          : url.origin;

        const cfBaseUrl = isTestMode 
          ? 'https://sandbox.cashfree.com/pg/orders' 
          : 'https://api.cashfree.com/pg/orders';

        const cfPayload = {
          order_id: orderId,
          order_amount: orderAmount,
          order_currency: 'INR',
          customer_details: {
            customer_id: customerId,
            customer_phone: customerPhone,
            customer_name: customerName,
            customer_email: customerEmail
          },
          order_meta: {
            return_url: `${returnOrigin}/orders?order_id={order_id}`
          },
          order_note: `Mr Bun & Brew Online Order #${orderId}`
        };

        const cfRes = await fetch(cfBaseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-version': '2023-08-01',
            'x-client-id': appId,
            'x-client-secret': secretKey
          },
          body: JSON.stringify(cfPayload)
        });

        const cfData: any = await cfRes.json().catch(() => ({}));

        if (!cfRes.ok || !cfData.payment_session_id) {
          console.error('Cashfree order creation error:', cfRes.status, cfData);
          const detail = cfData?.message || cfData?.code || `HTTP ${cfRes.status}`;
          return jsonResponse({
            success: false,
            error: `Cashfree error: ${detail}`
          }, 400);
        }

        return jsonResponse({
          success: true,
          orderId,
          paymentSessionId: cfData.payment_session_id,
          cfOrderId: cfData.cf_order_id,
          isTestMode
        });
      } catch (err: any) {
        console.error('Cashfree create-order exception:', err);
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 2. Verify Cashfree Payment Status
    if (url.pathname === '/api/payments/cashfree/verify-order' && request.method === 'POST') {
      try {
        await ensureTables(env.DB);
        const body: any = await request.json();
        const orderId = body.orderId;
        if (!orderId) {
          return jsonResponse({ success: false, error: 'Order ID is required.' }, 400);
        }

        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        let paymentOptions: any = {};
        try {
          paymentOptions = JSON.parse(currentSettings.payment_options_json || '{}');
        } catch {}

        const appId = String(paymentOptions.cashfreeAppId || env.CASHFREE_APP_ID || '').trim();
        const secretKey = String(paymentOptions.cashfreeSecretKey || env.CASHFREE_SECRET_KEY || '').trim();
        const isTestMode = secretKey.includes('_test_')
          ? true
          : secretKey.includes('_prod_')
            ? false
            : paymentOptions.isTestMode === true;

        if (!appId || !secretKey) {
          return jsonResponse({
            success: false,
            error: 'Cashfree credentials not configured.'
          }, 400);
        }

        const cfBaseUrl = isTestMode 
          ? `https://sandbox.cashfree.com/pg/orders/${orderId}` 
          : `https://api.cashfree.com/pg/orders/${orderId}`;

        const cfRes = await fetch(cfBaseUrl, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'x-api-version': '2023-08-01',
            'x-client-id': appId,
            'x-client-secret': secretKey
          }
        });

        const cfData: any = await cfRes.json();
        const isPaid = cfData.order_status === 'PAID';

        if (isPaid && env.DB) {
          await env.DB.prepare('UPDATE orders SET payment_status = "paid" WHERE id = ?').bind(orderId).run();
        }

        return jsonResponse({
          success: true,
          orderId,
          orderStatus: cfData.order_status,
          isPaid,
          cfOrder: cfData
        });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 3. Cashfree Server Webhook (marks order paid even if browser closes early)
    if (url.pathname === '/api/payments/cashfree/webhook' && request.method === 'POST') {
      try {
        await ensureTables(env.DB);
        const payload: any = await request.json().catch(() => ({}));
        const orderId = payload?.data?.order?.order_id || payload?.orderId;
        const paymentStatus = payload?.data?.payment?.payment_status;
        const eventType = payload?.type;

        if (orderId && (paymentStatus === 'SUCCESS' || eventType === 'PAYMENT_SUCCESS_WEBHOOK')) {
          if (env.DB) {
            await env.DB.prepare('UPDATE orders SET payment_status = "paid" WHERE id = ?').bind(orderId).run();
          }
        }
        return jsonResponse({ success: true, received: true, orderId: orderId || null });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 1. FEATURE 1 & 2: STORE SETTINGS (Logo, Name, Tagline, Phone, Email, Address, About Us, FSSAI, Payments)
    if (url.pathname === '/api/settings') {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        try {
          const authUser = await getAuthUser(request, env);
          const isAdmin = authUser && (authUser.role === 'admin' || authUser.role === 'owner');

          if (env.DB) {
            const row: any = await env.DB.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first();
            if (row) {
              const fullPaymentOptions = JSON.parse(row.payment_options_json || '{}');
              // Security: Mask/redact sensitive secret keys unless requested by an authenticated admin
              const safePaymentOptions = {
                ...fullPaymentOptions,
                cashfreeSecretKey: isAdmin ? (fullPaymentOptions.cashfreeSecretKey || env.CASHFREE_SECRET_KEY || '') : ''
              };

              return jsonResponse({
                success: true,
                settings: {
                  brandName: row.brand_name || DEFAULT_SETTINGS.brandName,
                  tagline: row.tagline || DEFAULT_SETTINGS.tagline,
                  logoUrl: row.logo_url || DEFAULT_SETTINGS.logoUrl,
                  phone: row.phone || DEFAULT_SETTINGS.phone,
                  email: row.email || DEFAULT_SETTINGS.email,
                  address: row.address || DEFAULT_SETTINGS.address,
                  aboutStory: row.about_story || DEFAULT_SETTINGS.aboutStory,
                  aboutHeroTitle: row.about_hero_title || DEFAULT_SETTINGS.aboutHeroTitle,
                  aboutHeroDescription: row.about_hero_description || DEFAULT_SETTINGS.aboutHeroDescription,
                  fssaiLicense: row.fssai_license || DEFAULT_SETTINGS.fssaiLicense,
                  msg91AuthKey: isAdmin ? (row.msg91_auth_key || env.MSG91_AUTH_KEY || '') : '',
                  msg91TemplateId: row.msg91_template_id || env.MSG91_TEMPLATE_ID || '',
                  msg91WidgetId: row.msg91_widget_id || env.MSG91_WIDGET_ID || DEFAULT_SETTINGS.msg91WidgetId || '',
                  msg91TokenAuth: isAdmin ? (row.msg91_token_auth || env.MSG91_TOKEN_AUTH || DEFAULT_SETTINGS.msg91TokenAuth || '') : '',
                  requireOtpVerification: row.require_otp_verification !== 0,
                  menuSortMode: row.menu_sort_mode || 'custom',
                  menuGroupByCategory: row.menu_group_by_category === 1,
                  orderAlertEnabled: row.order_alert_enabled !== 0,
                  orderAlertSound: row.order_alert_sound || 'classic_chime',
                  orderAlertVolume: row.order_alert_volume !== null && row.order_alert_volume !== undefined ? Number(row.order_alert_volume) : 85,
                  orderAlertCustomSoundUrl: row.order_alert_custom_sound_url || '',
                  orderAlertCustomSoundName: row.order_alert_custom_sound_name || '',
                  resendApiKey: isAdmin ? (row.resend_api_key || env.RESEND_API_KEY || '') : '',
                  resendFromEmail: row.resend_from_email || env.RESEND_FROM || DEFAULT_SETTINGS.resendFromEmail || '',
                  paymentOptions: safePaymentOptions
                }
              });
            }
          }
          return jsonResponse({ success: true, settings: DEFAULT_SETTINGS });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, settings: DEFAULT_SETTINGS }, 200);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const current: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
          
          const brandName = body.brandName ?? current.brand_name ?? DEFAULT_SETTINGS.brandName;
          const tagline = body.tagline ?? current.tagline ?? DEFAULT_SETTINGS.tagline;
          const logoUrl = body.logoUrl ?? current.logo_url ?? DEFAULT_SETTINGS.logoUrl;
          const phone = body.phone ?? current.phone ?? DEFAULT_SETTINGS.phone;
          const email = body.email ?? current.email ?? DEFAULT_SETTINGS.email;
          const address = body.address ?? current.address ?? DEFAULT_SETTINGS.address;
          const aboutStory = body.aboutStory ?? current.about_story ?? DEFAULT_SETTINGS.aboutStory;
          const aboutHeroTitle = body.aboutHeroTitle ?? current.about_hero_title ?? DEFAULT_SETTINGS.aboutHeroTitle;
          const aboutHeroDescription = body.aboutHeroDescription ?? current.about_hero_description ?? DEFAULT_SETTINGS.aboutHeroDescription;
          const fssaiLicense = body.fssaiLicense ?? current.fssai_license ?? DEFAULT_SETTINGS.fssaiLicense;
          const msg91AuthKey = body.msg91AuthKey ?? current.msg91_auth_key ?? '';
          const msg91TemplateId = body.msg91TemplateId ?? current.msg91_template_id ?? '';
          const msg91WidgetId = body.msg91WidgetId ?? current.msg91_widget_id ?? DEFAULT_SETTINGS.msg91WidgetId ?? '';
          const msg91TokenAuth = body.msg91TokenAuth ?? current.msg91_token_auth ?? DEFAULT_SETTINGS.msg91TokenAuth ?? '';
          const requireOtpVerification = body.requireOtpVerification !== undefined ? (body.requireOtpVerification ? 1 : 0) : (current.require_otp_verification ?? 1);
          const menuSortMode = body.menuSortMode ?? current.menu_sort_mode ?? 'custom';
          const menuGroupByCategory = body.menuGroupByCategory !== undefined ? (body.menuGroupByCategory ? 1 : 0) : (current.menu_group_by_category ?? 0);
          const orderAlertEnabled = body.orderAlertEnabled !== undefined ? (body.orderAlertEnabled ? 1 : 0) : (current.order_alert_enabled ?? 1);
          const validSounds = ['classic_chime', 'urgent_bell', 'kitchen_buzzer', 'melody_ping', 'counter_bell', 'ringing_bell', 'custom'];
          const orderAlertSound = validSounds.includes(body.orderAlertSound)
            ? body.orderAlertSound
            : (current.order_alert_sound || 'classic_chime');
          const rawVol = body.orderAlertVolume !== undefined ? Number(body.orderAlertVolume) : (current.order_alert_volume ?? 85);
          const orderAlertVolume = Number.isFinite(rawVol) ? Math.max(0, Math.min(100, Math.round(rawVol))) : 85;
          const orderAlertCustomSoundUrl = body.orderAlertCustomSoundUrl !== undefined
            ? String(body.orderAlertCustomSoundUrl || '').trim()
            : (current.order_alert_custom_sound_url || '');
          const orderAlertCustomSoundName = body.orderAlertCustomSoundName !== undefined
            ? String(body.orderAlertCustomSoundName || '').trim()
            : (current.order_alert_custom_sound_name || '');
          const incomingResendKey = typeof body.resendApiKey === 'string' ? body.resendApiKey.trim() : undefined;
          const resendApiKey = incomingResendKey !== undefined
            ? (incomingResendKey || current.resend_api_key || '')
            : (current.resend_api_key || '');
          const resendFromEmail = typeof body.resendFromEmail === 'string'
            ? (body.resendFromEmail.trim() || current.resend_from_email || DEFAULT_SETTINGS.resendFromEmail)
            : (current.resend_from_email || DEFAULT_SETTINGS.resendFromEmail);
          
          let paymentOptions = DEFAULT_SETTINGS.paymentOptions;
          if (current.payment_options_json) {
            try { paymentOptions = JSON.parse(current.payment_options_json); } catch {}
          }
          if (body.paymentOptions) {
            const incomingPayment = { ...body.paymentOptions };
            if (typeof incomingPayment.cashfreeAppId === 'string') {
              incomingPayment.cashfreeAppId = incomingPayment.cashfreeAppId.trim();
            }
            if (typeof incomingPayment.cashfreeSecretKey === 'string') {
              const trimmedSecret = incomingPayment.cashfreeSecretKey.trim();
              if (trimmedSecret) {
                incomingPayment.cashfreeSecretKey = trimmedSecret;
              } else {
                // Preserve existing stored secret if client sent an empty string
                incomingPayment.cashfreeSecretKey = paymentOptions.cashfreeSecretKey || '';
              }
            }
            paymentOptions = { ...paymentOptions, ...incomingPayment };
          }

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO store_settings (
                id, brand_name, tagline, logo_url, phone, email, address,
                about_story, about_hero_title, about_hero_description,
                fssai_license, msg91_auth_key, msg91_template_id, msg91_widget_id, msg91_token_auth, require_otp_verification, menu_sort_mode, menu_group_by_category, order_alert_enabled, order_alert_sound, order_alert_volume, order_alert_custom_sound_url, order_alert_custom_sound_name, resend_api_key, resend_from_email, payment_options_json, updated_at
              )
              VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
              ON CONFLICT(id) DO UPDATE SET
                brand_name = excluded.brand_name,
                tagline = excluded.tagline,
                logo_url = excluded.logo_url,
                phone = excluded.phone,
                email = excluded.email,
                address = excluded.address,
                about_story = excluded.about_story,
                about_hero_title = excluded.about_hero_title,
                about_hero_description = excluded.about_hero_description,
                fssai_license = excluded.fssai_license,
                msg91_auth_key = excluded.msg91_auth_key,
                msg91_template_id = excluded.msg91_template_id,
                msg91_widget_id = excluded.msg91_widget_id,
                msg91_token_auth = excluded.msg91_token_auth,
                require_otp_verification = excluded.require_otp_verification,
                menu_sort_mode = excluded.menu_sort_mode,
                menu_group_by_category = excluded.menu_group_by_category,
                order_alert_enabled = excluded.order_alert_enabled,
                order_alert_sound = excluded.order_alert_sound,
                order_alert_volume = excluded.order_alert_volume,
                order_alert_custom_sound_url = excluded.order_alert_custom_sound_url,
                order_alert_custom_sound_name = excluded.order_alert_custom_sound_name,
                resend_api_key = excluded.resend_api_key,
                resend_from_email = excluded.resend_from_email,
                payment_options_json = excluded.payment_options_json,
                updated_at = CURRENT_TIMESTAMP
            `).bind(
              brandName,
              tagline,
              logoUrl,
              phone,
              email,
              address,
              aboutStory,
              aboutHeroTitle,
              aboutHeroDescription,
              fssaiLicense,
              msg91AuthKey,
              msg91TemplateId,
              msg91WidgetId,
              msg91TokenAuth,
              requireOtpVerification,
              menuSortMode,
              menuGroupByCategory,
              orderAlertEnabled,
              orderAlertSound,
              orderAlertVolume,
              orderAlertCustomSoundUrl,
              orderAlertCustomSoundName,
              resendApiKey,
              resendFromEmail,
              JSON.stringify(paymentOptions)
            ).run();
          }

          return jsonResponse({
            success: true,
            settings: {
              brandName,
              tagline,
              logoUrl,
              phone,
              email,
              address,
              aboutStory,
              aboutHeroTitle,
              aboutHeroDescription,
              fssaiLicense,
              msg91AuthKey,
              msg91TemplateId,
              msg91WidgetId,
              msg91TokenAuth,
              requireOtpVerification: requireOtpVerification !== 0,
              menuSortMode,
              menuGroupByCategory: menuGroupByCategory === 1,
              orderAlertEnabled: orderAlertEnabled !== 0,
              orderAlertSound,
              orderAlertVolume,
              orderAlertCustomSoundUrl,
              orderAlertCustomSoundName,
              resendApiKey,
              resendFromEmail,
              paymentOptions
            },
            message: 'Settings updated in Cloudflare D1 database.'
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 1a. ADMIN TEST TRANSACTIONAL EMAIL (Resend API verification)
    if (url.pathname === '/api/settings/test-email' && request.method === 'POST') {
      const auth = await requireAuth(request, env, ['admin', 'owner']);
      if (auth.response) return auth.response;

      try {
        await ensureTables(env.DB);
        const body: any = await request.json().catch(() => ({}));
        const toEmail = String(body.toEmail || auth.user?.email || '').trim();
        const result = await sendTransactionalEmail(env, {
          to: toEmail,
          apiKeyOverride: body.resendApiKey,
          fromOverride: body.resendFromEmail,
          subject: `✅ Cloudflare Email Test | ${env.COMPANY_NAME || 'Mr Bun & Brew'}`,
          html: `<div style="font-family: sans-serif; padding: 16px;"><h2>Test Email Successful!</h2><p>Your Cloudflare Email Sending Service for <strong>${escapeEmailHtml(env.COMPANY_NAME || 'Mr Bun & Brew')}</strong> is active. Accepted and rejected order notifications will be delivered directly to customers at their email IDs.</p></div>`,
          text: `Test Email Successful! Your Cloudflare Email Sending Service for ${env.COMPANY_NAME || 'Mr Bun & Brew'} is active.`,
        });
        return jsonResponse({
          success: result.sent,
          result,
          error: result.error,
        }, result.sent ? 200 : 400);
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 1b. CUSTOMIZATION PRESETS (Reusable Sub-Category Option Lists)
    if (url.pathname === '/api/customization-presets' || url.pathname.startsWith('/api/customization-presets/')) {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM customization_presets ORDER BY created_at ASC').all();
            const presets = (results || []).map((r: any) => ({
              id: r.id,
              name: r.name,
              options: r.options_json ? JSON.parse(r.options_json) : {}
            }));
            return jsonResponse({ success: true, presets });
          }
          return jsonResponse({ success: true, presets: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, presets: [] }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          if (!name) {
            return jsonResponse({ success: false, error: 'Preset name is required.' }, 400);
          }
          const id = body.id || ('preset-' + Date.now());
          const options = body.options || {};
          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO customization_presets (id, name, options_json)
              VALUES (?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                options_json = excluded.options_json
            `).bind(id, name, JSON.stringify(options)).run();
          }
          return jsonResponse({ success: true, preset: { id, name, options } });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        const id = url.pathname.split('/').pop();
        if (env.DB && id) {
          await env.DB.prepare('DELETE FROM customization_presets WHERE id = ?').bind(id).run();
        }
        return jsonResponse({ success: true, message: 'Customization preset deleted' });
      }
    }

    // 1c. COMPANY EXPENSES & BUDGET API (CRUD in Cloudflare D1)
    if (url.pathname === '/api/expenses' || url.pathname.startsWith('/api/expenses/')) {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM expenses ORDER BY expense_date DESC, created_at DESC').all();
            const expenses = (results || []).map((r: any) => ({
              id: r.id,
              title: r.title,
              department: r.department,
              amount: Number(r.amount) || 0,
              expenseDate: r.expense_date,
              notes: r.notes || ''
            }));
            return jsonResponse({ success: true, expenses });
          }
          return jsonResponse({ success: true, expenses: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, expenses: [] }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;
        try {
          const body: any = await request.json();
          const title = String(body.title || '').trim();
          const department = String(body.department || 'Operations').trim();
          const amount = Number(body.amount || 0);
          const expenseDate = String(body.expenseDate || new Date().toISOString().split('T')[0]);
          const notes = String(body.notes || '').trim();
          if (!title || !Number.isFinite(amount) || amount <= 0) {
            return jsonResponse({ success: false, error: 'Valid expense title and amount (> 0) are required.' }, 400);
          }
          const id = body.id || ('exp-' + Date.now());
          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO expenses (id, title, department, amount, expense_date, notes)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                department = excluded.department,
                amount = excluded.amount,
                expense_date = excluded.expense_date,
                notes = excluded.notes
            `).bind(id, title, department, amount, expenseDate, notes).run();
          }
          return jsonResponse({ success: true, expense: { id, title, department, amount, expenseDate, notes } });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;
        const id = url.pathname.replace(/\/+$/, '').split('/').pop();
        if (env.DB && id && id !== 'expenses') {
          await env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run();
        }
        return jsonResponse({ success: true, message: 'Expense deleted' });
      }
    }

    // 1d. OWNER/ADMIN APPROVAL QUEUE FOR EMPLOYEE MENU & OUTLET CHANGES
    if (url.pathname === '/api/approvals' || url.pathname.startsWith('/api/approvals/')) {
      await ensureTables(env.DB);
      const auth = await requireAuth(request, env, ['admin', 'manager']);
      if (auth.response) return auth.response;

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM pending_approvals ORDER BY created_at DESC').all();
            const approvals = (results || []).map((r: any) => ({
              id: r.id,
              entityType: r.entity_type,
              action: r.action,
              entityId: r.entity_id,
              title: r.title,
              payload: r.payload_json ? JSON.parse(r.payload_json) : {},
              submittedByName: r.submitted_by_name || 'Staff',
              submittedByRole: r.submitted_by_role || 'manager',
              status: r.status || 'pending',
              createdAt: r.created_at
            }));
            return jsonResponse({ success: true, approvals });
          }
          return jsonResponse({ success: true, approvals: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, approvals: [] }, 500);
        }
      }

      if (request.method === 'POST' && url.pathname.endsWith('/approve')) {
        if (auth.user.role !== 'admin' && auth.user.role !== 'owner') {
          return jsonResponse({ success: false, error: 'Only Owner/Admin can approve changes.' }, 403);
        }
        const id = url.pathname.split('/')[3];
        try {
          if (env.DB) {
            const row: any = await env.DB.prepare('SELECT * FROM pending_approvals WHERE id = ?').bind(id).first();
            if (!row) return jsonResponse({ success: false, error: 'Approval request not found.' }, 404);
            const payload = JSON.parse(row.payload_json || '{}');
            if (row.entity_type === 'product') {
              await env.DB.prepare(`
                INSERT INTO products (
                  id, name, category, description, price, original_price,
                  is_veg, spicy_level, rating, reviews_count, image,
                  is_popular, is_new, tags, options_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name, category = excluded.category, description = excluded.description,
                  price = excluded.price, original_price = excluded.original_price, is_veg = excluded.is_veg,
                  spicy_level = excluded.spicy_level, image = excluded.image, is_popular = excluded.is_popular,
                  is_new = excluded.is_new, tags = excluded.tags, options_json = excluded.options_json
              `).bind(
                payload.id || row.entity_id,
                payload.name,
                payload.category,
                payload.description || '',
                Number(payload.price || 0),
                payload.originalPrice ? Number(payload.originalPrice) : null,
                payload.isVeg ? 1 : 0,
                payload.spicyLevel ?? 1,
                payload.rating ?? 4.8,
                payload.reviewsCount ?? 1,
                payload.image || '',
                payload.isPopular ? 1 : 0,
                payload.isNew ? 1 : 0,
                JSON.stringify(payload.tags || []),
                JSON.stringify(payload.options || null)
              ).run();
            } else if (row.entity_type === 'outlet') {
              await env.DB.prepare(`
                INSERT INTO outlets (
                  id, name, type, address, landmark, phone, timings,
                  status, image, features_json, seating_capacity, is_flagship
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name, type = excluded.type, address = excluded.address,
                  landmark = excluded.landmark, phone = excluded.phone, timings = excluded.timings,
                  status = excluded.status, image = excluded.image, features_json = excluded.features_json,
                  seating_capacity = excluded.seating_capacity, is_flagship = excluded.is_flagship
              `).bind(
                payload.id || row.entity_id,
                payload.name,
                payload.type || 'Dine-In • Takeaway',
                payload.address,
                payload.landmark || '',
                payload.phone || '9476088111',
                payload.timings || '11:00 AM – 11:00 PM',
                payload.status || 'Open Now',
                payload.image || '',
                JSON.stringify(payload.features || []),
                payload.seatingCapacity || '30 Guests',
                payload.isFlagship ? 1 : 0
              ).run();
            }
            await env.DB.prepare('UPDATE pending_approvals SET status = "approved" WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: 'Approved and published live.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'POST' && url.pathname.endsWith('/reject')) {
        if (auth.user.role !== 'admin' && auth.user.role !== 'owner') {
          return jsonResponse({ success: false, error: 'Only Owner/Admin can reject changes.' }, 403);
        }
        const id = url.pathname.split('/')[3];
        if (env.DB) {
          await env.DB.prepare('UPDATE pending_approvals SET status = "rejected" WHERE id = ?').bind(id).run();
        }
        return jsonResponse({ success: true, message: 'Change request rejected.' });
      }
    }

    // 2. FEATURE 3: DYNAMIC MENU PRODUCTS (CRUD in D1)
    if (url.pathname === '/api/products' || url.pathname.startsWith('/api/products/')) {
      await ensureTables(env.DB);

      // GET /api/products/:id/image - Serve product image binary directly from D1 without bloating list JSON
      if (url.pathname.startsWith('/api/products/') && url.pathname.endsWith('/image') && request.method === 'GET') {
        try {
          const id = decodeURIComponent(
            url.pathname.slice('/api/products/'.length, -'/image'.length)
          ).replace(/\/+$/, '').trim();
          if (!id || !env.DB) {
            return new Response('Image not found', { status: 404, headers: CORS_HEADERS });
          }
          const row: any = await env.DB.prepare('SELECT image FROM products WHERE id = ?').bind(id).first();
          return serveDataImageResponse(request, row?.image);
        } catch (err: any) {
          return new Response(err?.message || 'Error loading image', { status: 500, headers: CORS_HEADERS });
        }
      }

      const mapProductRow = (r: any) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        description: r.description || '',
        price: Number(r.price) || 0,
        originalPrice: r.original_price ? Number(r.original_price) : undefined,
        isVeg: r.is_veg === 1,
        spicyLevel: r.spicy_level,
        rating: Number(r.rating) || 4.8,
        reviewsCount: Number(r.reviews_count) || 12,
        image: r.image,
        isPopular: r.is_popular === 1,
        isNew: r.is_new === 1,
        orderIndex: Number(r.order_index ?? 0),
        tags: r.tags ? r.tags.split(',').map((t: string) => t.trim()).filter(Boolean) : [],
        options: r.options_json ? JSON.parse(r.options_json) : undefined
      });

      if (request.method === 'GET') {
        try {
          const category = url.searchParams.get('category');
          if (env.DB) {
            const imgExpr = `CASE WHEN length(image) > 8192 AND image LIKE 'data:%' THEN '/api/products/' || id || '/image?v=' || length(image) ELSE image END as image`;
            let query = `SELECT id, name, category, description, price, original_price, is_veg, spicy_level, rating, reviews_count, ${imgExpr}, is_popular, is_new, order_index, tags, options_json FROM products ORDER BY order_index ASC, created_at DESC`;
            let stmt = env.DB.prepare(query);
            if (category && category !== 'all') {
              query = `SELECT id, name, category, description, price, original_price, is_veg, spicy_level, rating, reviews_count, ${imgExpr}, is_popular, is_new, order_index, tags, options_json FROM products WHERE category = ? ORDER BY order_index ASC, created_at DESC`;
              stmt = env.DB.prepare(query).bind(category);
            }
            const { results } = await stmt.all();
            const mapped = (results || []).map(mapProductRow);
            return jsonResponse({ success: true, products: mapped });
          }
          return jsonResponse({ success: true, products: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, products: [] }, 500);
        }
      }

      // POST /api/products/reorder - Batch update product display order_index
      if (url.pathname === '/api/products/reorder' && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const itemsList: { id: string; orderIndex: number }[] = Array.isArray(body.items) ? body.items : [];
          if (env.DB && itemsList.length > 0) {
            const stmts = itemsList.map((it, idx) =>
              env.DB.prepare('UPDATE products SET order_index = ? WHERE id = ?').bind(
                Number(it.orderIndex ?? idx + 1),
                String(it.id)
              )
            );
            if (typeof env.DB.batch === 'function') {
              await env.DB.batch(stmts);
            } else {
              for (const s of stmts) await s.run();
            }
          }
          return jsonResponse({ success: true, message: 'Menu item display order updated.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const p: any = await request.json();
          const prodId = p.id || `prod-${Date.now()}`;

          // If submitted by non-admin/non-owner employee, queue for Owner/Admin approval
          if (auth.user.role !== 'admin' && auth.user.role !== 'owner') {
            if (env.DB) {
              const existing = await env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(prodId).first();
              const approvalId = `apr-${Date.now()}`;
              await env.DB.prepare(`
                INSERT INTO pending_approvals (id, entity_type, action, entity_id, title, payload_json, submitted_by_id, submitted_by_name, submitted_by_role, status)
                VALUES (?, 'product', ?, ?, ?, ?, ?, ?, ?, 'pending')
              `).bind(
                approvalId,
                existing ? 'update' : 'create',
                prodId,
                p.name || 'Menu Item',
                JSON.stringify({ ...p, id: prodId }),
                auth.user.id || '',
                auth.user.name || auth.user.email || 'Staff',
                auth.user.role || 'manager'
              ).run();
            }
            return jsonResponse({
              success: true,
              pendingApproval: true,
              message: 'Menu change submitted for Owner/Admin approval before going live.'
            });
          }
          const tagsStr = Array.isArray(p.tags) ? p.tags.join(',') : (p.tags || '');
          const imgToStore = p.image || '/logo.png';

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO products (
                id, name, category, description, price, original_price,
                is_veg, spicy_level, rating, reviews_count, image,
                is_popular, is_new, order_index, tags, options_json
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                category = excluded.category,
                description = excluded.description,
                price = excluded.price,
                original_price = excluded.original_price,
                is_veg = excluded.is_veg,
                spicy_level = excluded.spicy_level,
                rating = excluded.rating,
                reviews_count = excluded.reviews_count,
                image = excluded.image,
                is_popular = excluded.is_popular,
                is_new = excluded.is_new,
                order_index = excluded.order_index,
                tags = excluded.tags,
                options_json = excluded.options_json
            `).bind(
              prodId,
              p.name,
              p.category || 'burgers',
              p.description || '',
              Number(p.price) || 0,
              p.originalPrice ? Number(p.originalPrice) : null,
              p.isVeg ? 1 : 0,
              p.spicyLevel ?? 1,
              p.rating || 4.8,
              p.reviewsCount || 12,
              imgToStore,
              p.isPopular ? 1 : 0,
              p.isNew ? 1 : 0,
              Number(p.orderIndex ?? 0),
              tagsStr,
              p.options ? JSON.stringify(p.options) : null
            ).run();
          }

          return jsonResponse({
            success: true,
            product: {
              ...p,
              id: prodId,
              image: toImageEndpointIfLarge('/api/products', prodId, imgToStore)
            }
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/products/', '').trim();
          if (id && env.DB) {
            await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Product ${id} deleted from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 2b. DYNAMIC MENU CATEGORIES (CRUD in Cloudflare D1)
    if (url.pathname === '/api/categories' || url.pathname.startsWith('/api/categories/')) {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM categories ORDER BY order_index ASC, created_at ASC').all();
            const mapped = (results || []).map((r: any) => ({
              id: r.id,
              name: r.name,
              icon: r.icon || '🍽️',
              tag: r.tag || '',
              description: r.description || '',
              orderIndex: Number(r.order_index) || 0,
              isActive: r.is_active !== 0
            }));
            return jsonResponse({ success: true, categories: mapped });
          }
          return jsonResponse({ success: true, categories: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, categories: [] }, 500);
        }
      }

      // POST /api/categories/reorder - Batch update category display order
      if (url.pathname === '/api/categories/reorder' && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const catList: { id: string; orderIndex: number }[] = Array.isArray(body.categories) ? body.categories : [];
          if (env.DB && catList.length > 0) {
            const stmts = catList.map((c, idx) =>
              env.DB.prepare('UPDATE categories SET order_index = ? WHERE id = ?').bind(
                Number(c.orderIndex ?? idx + 1),
                String(c.id)
              )
            );
            if (typeof env.DB.batch === 'function') {
              await env.DB.batch(stmts);
            } else {
              for (const s of stmts) await s.run();
            }
          }
          return jsonResponse({ success: true, message: 'Category display order updated.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const c: any = await request.json();
          const name = (c.name || '').toString().trim();
          if (!name) {
            return jsonResponse({ success: false, error: 'Category name is required.' }, 400);
          }

          const rawId = (c.id || '').toString().trim().toLowerCase();
          const slugFromName = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || `cat-${Date.now()}`;
          const catId = rawId || slugFromName;
          const icon = (c.icon || '🍽️').toString().trim();
          const tag = (c.tag || '').toString().trim();
          const description = (c.description || '').toString().trim();
          const orderIndex = Number(c.orderIndex ?? 99);
          const isActive = c.isActive !== false;

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO categories (id, name, icon, tag, description, order_index, is_active)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                icon = excluded.icon,
                tag = excluded.tag,
                description = excluded.description,
                order_index = excluded.order_index,
                is_active = excluded.is_active
            `).bind(
              catId,
              name,
              icon,
              tag,
              description,
              orderIndex,
              isActive ? 1 : 0
            ).run();
          }

          return jsonResponse({
            success: true,
            category: {
              id: catId,
              name,
              icon,
              tag,
              description,
              orderIndex,
              isActive
            }
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/categories/', '').replace(/\/$/, '').trim();
          if (!id) {
            return jsonResponse({ success: false, error: 'Category ID is required.' }, 400);
          }
          if (env.DB) {
            await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Category "${id}" deleted from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 2B. GROCERY, BAKERY, COOL DRINKS & FROZEN MART (Separate from Main Food Menu)
    if (url.pathname === '/api/grocery-categories' || url.pathname.startsWith('/api/grocery-categories/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS grocery_categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            icon TEXT DEFAULT '🛒',
            description TEXT,
            order_index INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();

      } catch (e) {
        console.error('ensure grocery_categories error:', e);
      }

      if (request.method === 'GET') {
        try {
          const { results } = await env.DB.prepare(
            'SELECT * FROM grocery_categories ORDER BY order_index ASC, created_at ASC'
          ).all();
          return jsonResponse({ success: true, categories: results || [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      const auth = await requireAuth(request, env, ['admin', 'owner', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'POST') {
        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          if (!name) return jsonResponse({ success: false, error: 'Category name is required' }, 400);
          const id = String(body.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `cat-${Date.now()}`);
          await env.DB.prepare(
            'INSERT OR REPLACE INTO grocery_categories (id, name, icon, description, order_index, is_active) VALUES (?, ?, ?, ?, ?, ?)'
          ).bind(
            id,
            name,
            String(body.icon || '🛒'),
            String(body.description || ''),
            Number(body.order_index || 0),
            body.is_active === 0 || body.is_active === false ? 0 : 1
          ).run();
          return jsonResponse({ success: true, id });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        try {
          const id = url.pathname.replace('/api/grocery-categories/', '').replace(/\/$/, '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Category ID required' }, 400);
          await env.DB.prepare('DELETE FROM grocery_categories WHERE id = ?').bind(id).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    if (url.pathname === '/api/grocery-products' || url.pathname.startsWith('/api/grocery-products/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS grocery_products (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT,
            price REAL NOT NULL,
            original_price REAL,
            unit TEXT DEFAULT '1 pack',
            stock_qty INTEGER DEFAULT 50,
            is_available INTEGER DEFAULT 1,
            image TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
      } catch (e) {
        console.error('ensure grocery_products error:', e);
      }

      if (url.pathname.startsWith('/api/grocery-products/') && url.pathname.endsWith('/image') && request.method === 'GET') {
        try {
          const id = decodeURIComponent(
            url.pathname.slice('/api/grocery-products/'.length, -'/image'.length)
          ).replace(/\/+$/, '').trim();
          if (!id || !env.DB) {
            return new Response('Image not found', { status: 404, headers: CORS_HEADERS });
          }
          const row: any = await env.DB.prepare('SELECT image FROM grocery_products WHERE id = ?').bind(id).first();
          return serveDataImageResponse(request, row?.image);
        } catch (err: any) {
          return new Response(err?.message || 'Error loading image', { status: 500, headers: CORS_HEADERS });
        }
      }

      if (request.method === 'GET') {
        try {
          const imgExpr = `CASE WHEN length(image) > 8192 AND image LIKE 'data:%' THEN '/api/grocery-products/' || id || '/image?v=' || length(image) ELSE image END as image`;
          const { results } = await env.DB.prepare(
            `SELECT id, name, category, description, price, original_price, unit, stock_qty, is_available, ${imgExpr}, created_at FROM grocery_products ORDER BY created_at DESC`
          ).all();
          return jsonResponse({ success: true, products: results || [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, products: [] }, 500);
        }
      }

      const auth = await requireAuth(request, env, ['admin', 'owner', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'POST') {
        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          const category = String(body.category || '').trim();
          const price = Number(body.price);
          if (!name || !category || Number.isNaN(price)) {
            return jsonResponse({ success: false, error: 'Name, category, and valid price are required' }, 400);
          }
          const id = String(body.id || `groc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
          await env.DB.prepare(
            `INSERT INTO grocery_products (id, name, category, description, price, original_price, unit, stock_qty, is_available, image)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            id,
            name,
            category,
            String(body.description || ''),
            price,
            body.original_price ? Number(body.original_price) : null,
            String(body.unit || '1 pack'),
            Number(body.stock_qty ?? 50),
            body.is_available === 0 || body.is_available === false ? 0 : 1,
            String(body.image || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&auto=format&fit=crop')
          ).run();
          return jsonResponse({ success: true, id });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'PUT') {
        try {
          const id = url.pathname.replace('/api/grocery-products/', '').replace(/\/$/, '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Product ID required' }, 400);
          const body: any = await request.json();
          await env.DB.prepare(
            `UPDATE grocery_products
             SET name = ?, category = ?, description = ?, price = ?, original_price = ?, unit = ?, stock_qty = ?, is_available = ?, image = ?
             WHERE id = ?`
          ).bind(
            String(body.name || ''),
            String(body.category || ''),
            String(body.description || ''),
            Number(body.price || 0),
            body.original_price ? Number(body.original_price) : null,
            String(body.unit || '1 pack'),
            Number(body.stock_qty ?? 50),
            body.is_available === 0 || body.is_available === false ? 0 : 1,
            String(body.image || ''),
            id
          ).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        try {
          const id = url.pathname.replace('/api/grocery-products/', '').replace(/\/$/, '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Product ID required' }, 400);
          await env.DB.prepare('DELETE FROM grocery_products WHERE id = ?').bind(id).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 2C. DELIVERY ZONES (Pin Code, KM Range, Per-Pin Fee & Free Delivery Threshold)
    if (url.pathname === '/api/delivery-zones' || url.pathname.startsWith('/api/delivery-zones/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS delivery_zones (
            id TEXT PRIMARY KEY,
            pincode TEXT NOT NULL,
            area_name TEXT NOT NULL,
            max_km REAL DEFAULT 5,
            delivery_fee REAL DEFAULT 30,
            min_order_amount REAL DEFAULT 0,
            free_delivery_above REAL DEFAULT 499,
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
        try { await env.DB.prepare(`ALTER TABLE delivery_zones ADD COLUMN min_order_amount REAL DEFAULT 0`).run(); } catch {}
      } catch (e) {
        console.error('ensure delivery_zones error:', e);
      }

      if (request.method === 'GET') {
        try {
          const { results } = await env.DB.prepare(
            'SELECT * FROM delivery_zones ORDER BY pincode ASC, area_name ASC'
          ).all();
          return jsonResponse({ success: true, zones: results || [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'POST' || request.method === 'PUT') {
        try {
          const body: any = await request.json();
          const pincode = String(body.pincode || '').trim();
          const areaName = String(body.area_name || '').trim();
          if (!pincode || !areaName) {
            return jsonResponse({ success: false, error: 'Pin code and area name are required' }, 400);
          }
          const idFromPath = url.pathname.startsWith('/api/delivery-zones/')
            ? url.pathname.replace('/api/delivery-zones/', '').replace(/\/$/, '').trim()
            : '';
          const id = idFromPath || String(body.id || `dz-${pincode}-${Date.now()}`);
          await env.DB.prepare(
            `INSERT OR REPLACE INTO delivery_zones (id, pincode, area_name, max_km, delivery_fee, min_order_amount, free_delivery_above, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            id,
            pincode,
            areaName,
            Number(body.max_km ?? 5),
            Number(body.delivery_fee ?? 30),
            Number(body.min_order_amount ?? 0),
            Number(body.free_delivery_above ?? 499),
            body.is_active === 0 || body.is_active === false ? 0 : 1
          ).run();
          return jsonResponse({ success: true, id });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        try {
          const id = url.pathname.replace('/api/delivery-zones/', '').replace(/\/$/, '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Zone ID required' }, 400);
          await env.DB.prepare('DELETE FROM delivery_zones WHERE id = ?').bind(id).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 2D. MART VENDORS (Bulk Grocery/Mart Orders & Vendor Discounts)
    if (url.pathname === '/api/mart-vendors' || url.pathname.startsWith('/api/mart-vendors/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS mart_vendors (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            contact_person TEXT,
            phone TEXT NOT NULL,
            email TEXT,
            gst_number TEXT,
            discount_percent REAL DEFAULT 0,
            total_orders INTEGER DEFAULT 0,
            total_order_value REAL DEFAULT 0,
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
      } catch (e) {
        console.error('ensure mart_vendors error:', e);
      }

      const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'GET') {
        try {
          const { results } = await env.DB.prepare(
            'SELECT * FROM mart_vendors ORDER BY created_at DESC'
          ).all();
          return jsonResponse({ success: true, vendors: results || [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          const phone = String(body.phone || '').trim();
          if (!name || !phone) {
            return jsonResponse({ success: false, error: 'Vendor name and phone are required' }, 400);
          }
          const idFromPath = url.pathname.startsWith('/api/mart-vendors/')
            ? url.pathname.replace('/api/mart-vendors/', '').replace(/\/$/, '').trim()
            : '';
          const id = idFromPath || String(body.id || `vnd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
          await env.DB.prepare(
            `INSERT OR REPLACE INTO mart_vendors
             (id, name, contact_person, phone, email, gst_number, discount_percent, total_orders, total_order_value, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            id,
            name,
            String(body.contact_person || ''),
            phone,
            String(body.email || ''),
            String(body.gst_number || ''),
            Number(body.discount_percent ?? 0),
            Number(body.total_orders ?? 0),
            Number(body.total_order_value ?? 0),
            String(body.notes || '')
          ).run();
          return jsonResponse({ success: true, id });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        try {
          const id = url.pathname.replace('/api/mart-vendors/', '').replace(/\/$/, '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Vendor ID required' }, 400);
          await env.DB.prepare('DELETE FROM mart_vendors WHERE id = ?').bind(id).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 2E. LIVE LOGGED-IN USER ACTIVE CARTS (Auto-clears after 24 hours; excludes guests)
    if (url.pathname === '/api/cart-presence' || url.pathname.startsWith('/api/cart-presence/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS user_sessions_cart (
            session_key TEXT PRIMARY KEY,
            user_id TEXT,
            user_name TEXT,
            user_phone TEXT,
            user_email TEXT,
            is_logged_in INTEGER DEFAULT 0,
            cart_items_json TEXT DEFAULT '[]',
            cart_total REAL DEFAULT 0,
            last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
        try {
          await env.DB.prepare('ALTER TABLE user_sessions_cart ADD COLUMN user_email TEXT').run();
        } catch {}
      } catch {}

      if (request.method === 'POST') {
        try {
          // Only record live cart details for authenticated logged-in users
          const authUser = await getAuthUser(request, env);
          const body: any = await request.json();

          const userId = String(authUser?.id || (body.isLoggedIn ? body.userId : '') || '').trim();
          const isLoggedIn = Boolean(authUser?.id || (body.isLoggedIn && userId && !userId.startsWith('guest-')));
          if (!isLoggedIn || !userId) {
            return jsonResponse({ success: true, ignored: true, reason: 'Guest sessions are not tracked' });
          }

          // Automatically clear sessions older than 24 hours & any legacy guest records
          await env.DB.prepare(
            `DELETE FROM user_sessions_cart WHERE last_seen < datetime('now', '-24 hours') OR is_logged_in != 1`
          ).run();

          const items = Array.isArray(body.items) ? body.items : [];
          if (items.length === 0) {
            await env.DB.prepare('DELETE FROM user_sessions_cart WHERE session_key = ? OR user_id = ?')
              .bind(userId, userId)
              .run();
            return jsonResponse({ success: true, cleared: true });
          }

          const userName = String(authUser?.name || body.userName || 'Customer').trim();
          const userPhone = String(authUser?.phone || body.userPhone || '').trim();
          const userEmail = String(authUser?.email || body.userEmail || '').trim();

          await env.DB.prepare(
            `INSERT OR REPLACE INTO user_sessions_cart
             (session_key, user_id, user_name, user_phone, user_email, is_logged_in, cart_items_json, cart_total, last_seen)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP)`
          ).bind(
            userId,
            userId,
            userName,
            userPhone,
            userEmail,
            JSON.stringify(items),
            Number(body.cartTotal || 0)
          ).run();
          return jsonResponse({ success: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'GET') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
        if (auth.response) return auth.response;
        try {
          // Purge expired (>24 hours), guest, or empty-cart rows
          await env.DB.prepare(
            `DELETE FROM user_sessions_cart WHERE last_seen < datetime('now', '-24 hours') OR is_logged_in != 1 OR cart_total <= 0`
          ).run();
          const { results } = await env.DB.prepare(
            `SELECT * FROM user_sessions_cart WHERE is_logged_in = 1 AND cart_total > 0 AND last_seen >= datetime('now', '-24 hours') ORDER BY last_seen DESC LIMIT 50`
          ).all();
          return jsonResponse({ success: true, sessions: results || [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
        if (auth.response) return auth.response;
        const key = url.pathname.startsWith('/api/cart-presence/')
          ? url.pathname.replace('/api/cart-presence/', '').replace(/\/$/, '').trim()
          : '';
        if (key) {
          await env.DB.prepare('DELETE FROM user_sessions_cart WHERE session_key = ?').bind(key).run();
        } else {
          await env.DB.prepare('DELETE FROM user_sessions_cart').run();
        }
        return jsonResponse({ success: true });
      }
    }

    // 2F. STOCK INVENTORY & VENDOR RAW PRODUCTS
    if (url.pathname === '/api/stock-inventory' || url.pathname.startsWith('/api/stock-inventory/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS stock_inventory (
            id TEXT PRIMARY KEY,
            item_name TEXT NOT NULL,
            category TEXT DEFAULT 'Raw Material',
            quantity REAL DEFAULT 0,
            unit TEXT DEFAULT 'kg',
            min_threshold REAL DEFAULT 5,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
      } catch {}

      const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM stock_inventory ORDER BY item_name ASC').all();
        return jsonResponse({ success: true, items: results || [] });
      }
      if (request.method === 'POST' || request.method === 'PUT') {
        const body: any = await request.json();
        const itemName = String(body.item_name || '').trim();
        if (!itemName) return jsonResponse({ success: false, error: 'Item name required' }, 400);
        const idFromPath = url.pathname.startsWith('/api/stock-inventory/')
          ? url.pathname.replace('/api/stock-inventory/', '').replace(/\/$/, '').trim()
          : '';
        const id = idFromPath || String(body.id || `stk-${Date.now()}`);
        await env.DB.prepare(
          `INSERT OR REPLACE INTO stock_inventory (id, item_name, category, quantity, unit, min_threshold, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
        ).bind(
          id,
          itemName,
          String(body.category || 'Raw Material'),
          Number(body.quantity ?? 0),
          String(body.unit || 'kg'),
          Number(body.min_threshold ?? 5)
        ).run();
        return jsonResponse({ success: true, id });
      }
      if (request.method === 'DELETE') {
        const id = url.pathname.replace('/api/stock-inventory/', '').replace(/\/$/, '').trim();
        await env.DB.prepare('DELETE FROM stock_inventory WHERE id = ?').bind(id).run();
        return jsonResponse({ success: true });
      }
    }

    if (url.pathname === '/api/vendor-raw-products' || url.pathname.startsWith('/api/vendor-raw-products/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS vendor_raw_products (
            id TEXT PRIMARY KEY,
            vendor_id TEXT NOT NULL,
            vendor_name TEXT,
            product_name TEXT NOT NULL,
            unit TEXT DEFAULT 'kg',
            unit_price REAL DEFAULT 0,
            min_order_qty REAL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
      } catch {}

      const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
      if ('error' in auth) return auth.error;

      if (request.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM vendor_raw_products ORDER BY created_at DESC').all();
        return jsonResponse({ success: true, products: results || [] });
      }
      if (request.method === 'POST') {
        const body: any = await request.json();
        const productName = String(body.product_name || '').trim();
        const vendorId = String(body.vendor_id || '').trim();
        if (!productName || !vendorId) return jsonResponse({ success: false, error: 'Vendor and product name required' }, 400);
        const id = String(body.id || `vrp-${Date.now()}`);
        await env.DB.prepare(
          `INSERT OR REPLACE INTO vendor_raw_products (id, vendor_id, vendor_name, product_name, unit, unit_price, min_order_qty)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          id,
          vendorId,
          String(body.vendor_name || ''),
          productName,
          String(body.unit || 'kg'),
          Number(body.unit_price ?? 0),
          Number(body.min_order_qty ?? 1)
        ).run();
        return jsonResponse({ success: true, id });
      }
      if (request.method === 'DELETE') {
        const id = url.pathname.replace('/api/vendor-raw-products/', '').replace(/\/$/, '').trim();
        await env.DB.prepare('DELETE FROM vendor_raw_products WHERE id = ?').bind(id).run();
        return jsonResponse({ success: true });
      }
    }

    // 2G. FINANCE & BALANCE SHEET LEDGER
    if (url.pathname === '/api/finance-entries' || url.pathname.startsWith('/api/finance-entries/')) {
      try {
        await env.DB.prepare(`
          CREATE TABLE IF NOT EXISTS finance_entries (
            id TEXT PRIMARY KEY,
            entry_type TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT,
            amount REAL NOT NULL,
            entry_date TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `).run();
      } catch {}

      const auth = await requireAuth(request, env, ['admin', 'owner', 'manager']);
      if ('error' in auth) return auth.error;

      if (request.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM finance_entries ORDER BY entry_date DESC, created_at DESC').all();
        return jsonResponse({ success: true, entries: results || [] });
      }
      if (request.method === 'POST' || request.method === 'PUT') {
        const body: any = await request.json();
        const entryType = String(body.entry_type || 'expenditure');
        const category = String(body.category || '').trim();
        const amount = Number(body.amount);
        if (!category || Number.isNaN(amount)) {
          return jsonResponse({ success: false, error: 'Category and valid amount are required' }, 400);
        }
        const idFromPath = url.pathname.startsWith('/api/finance-entries/')
          ? url.pathname.replace('/api/finance-entries/', '').replace(/\/$/, '').trim()
          : '';
        const id = idFromPath || String(body.id || `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await env.DB.prepare(
          `INSERT OR REPLACE INTO finance_entries (id, entry_type, category, description, amount, entry_date)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).bind(
          id,
          entryType,
          category,
          String(body.description || ''),
          amount,
          String(body.entry_date || new Date().toISOString().slice(0, 10))
        ).run();
        return jsonResponse({ success: true, id });
      }
      if (request.method === 'DELETE') {
        const id = url.pathname.replace('/api/finance-entries/', '').replace(/\/$/, '').trim();
        await env.DB.prepare('DELETE FROM finance_entries WHERE id = ?').bind(id).run();
        return jsonResponse({ success: true });
      }
    }

    // 3. FEATURE 4: DYNAMIC OFFERS & DISCOUNTS (CRUD in D1)
    if (url.pathname === '/api/offers' || url.pathname.startsWith('/api/offers/')) {
      await ensureTables(env.DB);
      if (env.DB) {
        try { await env.DB.prepare(`ALTER TABLE offers ADD COLUMN offer_scope TEXT DEFAULT 'cafe'`).run(); } catch {}
        try { await env.DB.prepare(`ALTER TABLE offers ADD COLUMN target_category TEXT DEFAULT 'all'`).run(); } catch {}
        try { await env.DB.prepare(`ALTER TABLE offers ADD COLUMN applicable_order_type TEXT DEFAULT 'all'`).run(); } catch {}
      }

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM offers ORDER BY created_at DESC').all();
            const mapped = (results || []).map((r: any) => ({
              id: r.id,
              code: r.code,
              title: r.title,
              description: r.description || '',
              discountType: r.discount_type,
              discountValue: r.discount_value,
              minOrderAmount: r.min_order_amount || 0,
              maxDiscount: r.max_discount,
              offerScope: r.offer_scope || 'cafe',
              targetCategory: r.target_category || 'all',
              applicableOrderType: (r.applicable_order_type || 'all') as 'all' | 'takeaway' | 'delivery',
              isActive: r.is_active === 1
            }));
            return jsonResponse({ success: true, offers: mapped });
          }
          return jsonResponse({ success: true, offers: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, offers: [] }, 500);
        }
      }

      if (request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
        if (auth.response) return auth.response;

        try {
          const o: any = await request.json();
          const offerId = o.id || `off-${Date.now()}`;
          const code = (o.code || '').trim().toUpperCase();

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO offers (
                id, code, title, description, discount_type, discount_value,
                min_order_amount, max_discount, offer_scope, target_category, applicable_order_type, is_active
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                code = excluded.code,
                title = excluded.title,
                description = excluded.description,
                discount_type = excluded.discount_type,
                discount_value = excluded.discount_value,
                min_order_amount = excluded.min_order_amount,
                max_discount = excluded.max_discount,
                offer_scope = excluded.offer_scope,
                target_category = excluded.target_category,
                applicable_order_type = excluded.applicable_order_type,
                is_active = excluded.is_active
            `).bind(
              offerId,
              code,
              o.title || '',
              o.description || '',
              o.discountType || 'percentage',
              o.discountValue || 0,
              o.minOrderAmount || 0,
              o.maxDiscount || null,
              o.offerScope || 'cafe',
              o.targetCategory || 'all',
              o.applicableOrderType || 'all',
              o.isActive ? 1 : 0
            ).run();
          }

          return jsonResponse({ success: true, offer: { ...o, id: offerId, code } }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/offers/', '').trim();
          if (id && env.DB) {
            await env.DB.prepare('DELETE FROM offers WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Offer ${id} removed from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 4. FEATURE 5: MULTIPLE OUTLETS (CRUD in D1)
    if (url.pathname === '/api/outlets' || url.pathname.startsWith('/api/outlets/')) {
      await ensureTables(env.DB);

      if (url.pathname.startsWith('/api/outlets/') && url.pathname.endsWith('/image') && request.method === 'GET') {
        try {
          const id = decodeURIComponent(
            url.pathname.slice('/api/outlets/'.length, -'/image'.length)
          ).replace(/\/+$/, '').trim();
          if (!id || !env.DB) {
            return new Response('Image not found', { status: 404, headers: CORS_HEADERS });
          }
          const row: any = await env.DB.prepare('SELECT image FROM outlets WHERE id = ?').bind(id).first();
          return serveDataImageResponse(request, row?.image);
        } catch (err: any) {
          return new Response(err?.message || 'Error loading image', { status: 500, headers: CORS_HEADERS });
        }
      }

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const imgExpr = `CASE WHEN length(image) > 8192 AND image LIKE 'data:%' THEN '/api/outlets/' || id || '/image?v=' || length(image) ELSE image END as image`;
            const { results } = await env.DB.prepare(
              `SELECT id, name, type, address, landmark, phone, timings, status, ${imgExpr}, features_json, seating_capacity, is_flagship FROM outlets ORDER BY is_flagship DESC, created_at ASC`
            ).all();
            const mapped = (results || []).map((r: any) => ({
              id: r.id,
              name: r.name,
              type: r.type,
              address: r.address,
              landmark: r.landmark || '',
              phone: r.phone,
              timings: r.timings,
              status: r.status,
              image: r.image,
              features: r.features_json ? JSON.parse(r.features_json) : [],
              seatingCapacity: r.seating_capacity || '',
              isFlagship: r.is_flagship === 1
            }));
            return jsonResponse({ success: true, outlets: mapped });
          }
          return jsonResponse({ success: true, outlets: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, outlets: [] }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const o: any = await request.json();
          const name = (o.name || '').toString().trim();
          const address = (o.address || '').toString().trim();
          if (!name || !address) {
            return jsonResponse({ success: false, error: 'Outlet name and address are required.' }, 400);
          }

          const outletId = (o.id || `outlet-${Date.now()}`).toString().trim();
          const type = (o.type || 'Dine-In • Takeaway').toString().trim();
          const landmark = (o.landmark || '').toString().trim();
          const phone = (o.phone || '9476088111').toString().trim();
          const timings = (o.timings || '11:00 AM – 11:00 PM').toString().trim();
          const status = (o.status || 'Open Now').toString().trim();
          const image = (o.image || '/logo.png').toString().trim();
          const featuresList = Array.isArray(o.features)
            ? o.features.map((f: any) => String(f).trim()).filter(Boolean)
            : [];
          const seatingCapacity = (o.seatingCapacity || '').toString().trim();
          const isFlagship = Boolean(o.isFlagship);

          // If submitted by non-admin/non-owner employee, queue for Owner/Admin approval
          if (auth.user.role !== 'admin' && auth.user.role !== 'owner') {
            if (env.DB) {
              const existing = await env.DB.prepare('SELECT id FROM outlets WHERE id = ?').bind(outletId).first();
              const approvalId = `apr-${Date.now()}`;
              await env.DB.prepare(`
                INSERT INTO pending_approvals (id, entity_type, action, entity_id, title, payload_json, submitted_by_id, submitted_by_name, submitted_by_role, status)
                VALUES (?, 'outlet', ?, ?, ?, ?, ?, ?, ?, 'pending')
              `).bind(
                approvalId,
                existing ? 'update' : 'create',
                outletId,
                name,
                JSON.stringify({ ...o, id: outletId, name, type, address, landmark, phone, timings, status, image, features: featuresList, seatingCapacity, isFlagship }),
                auth.user.id || '',
                auth.user.name || auth.user.email || 'Staff',
                auth.user.role || 'manager'
              ).run();
            }
            return jsonResponse({
              success: true,
              pendingApproval: true,
              message: 'Outlet change submitted for Owner/Admin approval before going live.'
            });
          }

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO outlets (
                id, name, type, address, landmark, phone, timings,
                status, image, features_json, seating_capacity, is_flagship
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                type = excluded.type,
                address = excluded.address,
                landmark = excluded.landmark,
                phone = excluded.phone,
                timings = excluded.timings,
                status = excluded.status,
                image = excluded.image,
                features_json = excluded.features_json,
                seating_capacity = excluded.seating_capacity,
                is_flagship = excluded.is_flagship
            `).bind(
              outletId,
              name,
              type,
              address,
              landmark,
              phone,
              timings,
              status,
              image,
              JSON.stringify(featuresList),
              seatingCapacity,
              isFlagship ? 1 : 0
            ).run();
          }

          return jsonResponse({
            success: true,
            outlet: {
              id: outletId,
              name,
              type,
              address,
              landmark,
              phone,
              timings,
              status,
              image: toImageEndpointIfLarge('/api/outlets', outletId, image),
              features: featuresList,
              seatingCapacity,
              isFlagship
            }
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/outlets/', '').replace(/\/$/, '').trim();
          if (!id) {
            return jsonResponse({ success: false, error: 'Outlet ID is required.' }, 400);
          }
          if (env.DB) {
            await env.DB.prepare('DELETE FROM outlets WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Outlet ${id} removed from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 5a. ULTRA-LIGHT ORDER STATUS DELTA SYNC (ETag 304 + Minimal Projection to save Bandwidth & D1 Budget)
    if (url.pathname === '/api/orders/live-status' && request.method === 'GET') {
      await ensureTables(env.DB);
      try {
        const authUser = await getAuthUser(request, env);
        const idsParam = (url.searchParams.get('ids') || '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^ORD-[A-Za-z0-9_-]+$/.test(s))
          .slice(0, 15);

        const emailParam = (authUser?.email || url.searchParams.get('email') || '').trim().toLowerCase();
        const rawPhone = (authUser?.phone || url.searchParams.get('phone') || '').trim();
        const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
        const userIdParam = (authUser?.id || '').trim();

        if (!env.DB) {
          return jsonResponse({ success: true, etag: 'empty', orders: [] });
        }

        const clauses: string[] = [];
        const params: any[] = [];

        if (userIdParam) {
          clauses.push('user_id = ?');
          params.push(userIdParam);
        }
        if (emailParam) {
          clauses.push('LOWER(customer_email) = ?');
          params.push(emailParam);
        }
        if (cleanPhone.length >= 10) {
          clauses.push('customer_phone = ? OR customer_phone = ?');
          params.push(rawPhone, cleanPhone);
        }
        if (idsParam.length > 0) {
          clauses.push(`id IN (${idsParam.map(() => '?').join(',')})`);
          params.push(...idsParam);
        }

        if (clauses.length === 0) {
          return jsonResponse({ success: true, etag: 'none', orders: [] });
        }

        const sql = `
          SELECT id, order_status, approved_at, assigned_partner_id, assigned_partner_name, assigned_partner_phone, COALESCE(updated_at, approved_at, created_at) AS status_updated_at
          FROM orders
          WHERE ${clauses.join(' OR ')}
          ORDER BY created_at DESC
          LIMIT 15
        `;

        const { results } = await env.DB.prepare(sql).bind(...params).all();
        const compactOrders = (results || []).map((r: any) => ({
          id: r.id,
          orderStatus: r.order_status,
          approvedAt: r.approved_at || undefined,
          assignedPartnerId: r.assigned_partner_id || undefined,
          assignedPartnerName: r.assigned_partner_name || undefined,
          assignedPartnerPhone: r.assigned_partner_phone || undefined,
          updatedAt: r.status_updated_at || undefined,
        }));

        const fingerprint = compactOrders
          .map((o: any) => `${o.id}:${o.orderStatus}:${o.assignedPartnerId || ''}:${o.assignedPartnerName || ''}:${o.assignedPartnerPhone || ''}:${o.updatedAt || ''}`)
          .join('|');
        const etag = `"s-${fnv1aHash(fingerprint)}"`;

        const ifNoneMatch = (request.headers.get('If-None-Match') || '').trim();
        const queryV = (url.searchParams.get('v') || '').trim();
        if (ifNoneMatch === etag || (queryV && queryV === etag.replace(/"/g, ''))) {
          return new Response(null, {
            status: 304,
            headers: {
              ...CORS_HEADERS,
              'ETag': etag,
              'Cache-Control': 'no-store',
            },
          });
        }

        return new Response(
          JSON.stringify({
            success: true,
            etag: etag.replace(/"/g, ''),
            orders: compactOrders,
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ...CORS_HEADERS,
              'ETag': etag,
              'Cache-Control': 'no-store',
            },
          }
        );
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 5. ORDERS API: Full Customer & Owner Workflow with Approval in D1
    if (url.pathname === '/api/orders' || url.pathname.startsWith('/api/orders/')) {
      await ensureTables(env.DB);

      // GET All or By Email/Phone/ID
      if (request.method === 'GET') {
        try {
          const email = url.searchParams.get('email');
          const phone = url.searchParams.get('phone');
          const orderId = url.searchParams.get('id');

          // If fetching all orders across the business, require staff or admin authorization
          if (!email && !phone && !orderId) {
            const auth = await requireAuth(request, env, ['admin', 'manager', 'waiter', 'delivery_partner']);
            if (auth.response) return auth.response;
          }

          if (env.DB) {
            let query = 'SELECT * FROM orders ORDER BY created_at DESC LIMIT 100';
            let stmt = env.DB.prepare(query);
            if (orderId) {
              query = 'SELECT * FROM orders WHERE id = ? LIMIT 1';
              stmt = env.DB.prepare(query).bind(orderId);
            } else if (email) {
              query = 'SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC LIMIT 50';
              stmt = env.DB.prepare(query).bind(email);
            } else if (phone) {
              const cleanPhone = phone.replace(/\D/g, '').slice(-10);
              query = 'SELECT * FROM orders WHERE customer_phone = ? OR customer_phone = ? ORDER BY created_at DESC LIMIT 50';
              stmt = env.DB.prepare(query).bind(phone, cleanPhone);
            }
            const { results } = await stmt.all();
            const mapped = (results || []).map(mapOrderRow);
            return jsonResponse({ success: true, orders: mapped });
          }
          return jsonResponse({ success: true, orders: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // POST Create Order
      if (request.method === 'POST' && url.pathname === '/api/orders') {
        try {
          const body: any = await request.json();
          const orderId = body.id || ('ORD-' + Math.floor(10000 + Math.random() * 90000));
          const now = new Date().toISOString();

          const adminNotification = {
            sentToPhone: '9476088111',
            sentToEmail: 'contact@mrbun.in',
            dispatchedAt: now,
            type: 'order_placed_to_owner',
            message: `[NEW MR BUN ORDER #${orderId}] ${body.customerName} (${body.customerPhone}) ordered ${body.items?.length || 0} items worth ₹${body.totalAmount} via ${body.paymentMethod?.toUpperCase()}. STATUS: PENDING OWNER APPROVAL.`
          };

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO orders (
                id, user_id, customer_name, customer_email, customer_phone,
                delivery_type, delivery_address, delivery_lat, delivery_lng, items_json, subtotal, discount,
                tax, delivery_fee, total_amount, payment_method, payment_status,
                order_status, order_notes, fssai_license, admin_notification_json, updated_at, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              orderId,
              body.userId || null,
              body.customerName || 'Customer',
              body.customerEmail || 'contact@mrbun.in',
              body.customerPhone || '9476088111',
              body.deliveryType || 'delivery',
              body.deliveryAddress || 'Dine-in / Pickup',
              typeof body.deliveryLat === 'number' && Number.isFinite(body.deliveryLat) ? body.deliveryLat : null,
              typeof body.deliveryLng === 'number' && Number.isFinite(body.deliveryLng) ? body.deliveryLng : null,
              JSON.stringify(body.items || []),
              body.subtotal || 0,
              body.discount || 0,
              body.tax || 0,
              body.deliveryFee || 0,
              body.totalAmount || 0,
              body.paymentMethod || 'upi',
              body.paymentStatus || (body.paymentMethod === 'cod' ? 'pending' : 'paid'),
              'pending', // Starts as pending owner approval
              body.orderNotes || '',
              '22926112000173',
              JSON.stringify(adminNotification),
              now,
              now
            ).run();
            ctx?.waitUntil?.(sendMsg91OrderSms(env, '9476088111', orderId, body.totalAmount || 0, 'New Order'));
          }

          return jsonResponse({
            success: true,
            orderId,
            message: 'Order created in Cloudflare D1. Owner alerted; awaiting approval.',
            adminNotification
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }

      // POST Assign Delivery Partner to Order
      if (url.pathname.endsWith('/assign-partner') && (request.method === 'POST' || request.method === 'PATCH')) {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'waiter']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const orderId = parts[parts.length - 2];
          const body: any = await request.json();
          const partnerId = String(body.partnerId || '').trim();
          const markOutForDelivery = body.markOutForDelivery !== false;
          const now = new Date().toISOString();

          if (!env.DB) {
            return jsonResponse({ success: false, error: 'Database unavailable.' }, 500);
          }

          const order: any = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
          if (!order) {
            return jsonResponse({ success: false, error: 'Order not found.' }, 404);
          }

          if (!partnerId) {
            await env.DB.prepare(
              'UPDATE orders SET assigned_partner_id = NULL, assigned_partner_name = NULL, assigned_partner_phone = NULL, assigned_at = NULL, updated_at = ? WHERE id = ?'
            ).bind(now, orderId).run();
            return jsonResponse({ success: true, message: 'Delivery partner unassigned.', assignedPartnerId: null });
          }

          const partner: any = await env.DB.prepare('SELECT * FROM delivery_partners WHERE id = ?').bind(partnerId).first();
          if (!partner) {
            return jsonResponse({ success: false, error: 'Delivery partner not found.' }, 404);
          }
          if (partner.verification_status !== 'verified') {
            return jsonResponse({ success: false, error: 'Only verified delivery partners can be assigned orders.' }, 400);
          }

          const nextStatus =
            markOutForDelivery && order.order_status !== 'delivered' && order.order_status !== 'cancelled'
              ? 'out_for_delivery'
              : order.order_status;

          await env.DB.prepare(
            `UPDATE orders
             SET assigned_partner_id = ?, assigned_partner_name = ?, assigned_partner_phone = ?, assigned_at = ?, order_status = ?, updated_at = ?
             WHERE id = ?`
          ).bind(partner.id, partner.name, partner.phone, now, nextStatus, now, orderId).run();

          return jsonResponse({
            success: true,
            orderId,
            assignedPartnerId: partner.id,
            assignedPartnerName: partner.name,
            assignedPartnerPhone: partner.phone,
            assignedAt: now,
            orderStatus: nextStatus,
            message: `Order #${orderId} assigned to ${partner.name} (${partner.phone}).`
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // POST Approve Order: moves from pending -> confirmed, dispatches real Email + SMS
      if (url.pathname.endsWith('/approve') && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'manager', 'waiter', 'delivery_partner']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const orderId = parts[parts.length - 2];
          const now = new Date().toISOString();

          if (env.DB) {
            const order: any = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
            if (!order) {
              return jsonResponse({ success: false, message: 'Order not found' }, 404);
            }

            let itemsSummary = 'Chef-crafted Mr Bun & Brew order';
            try {
              const parsedItems = JSON.parse(order.items_json || '[]');
              if (Array.isArray(parsedItems) && parsedItems.length > 0) {
                itemsSummary = parsedItems
                  .map((it: any) => `${it.quantity || 1}x ${it.product?.name || it.name || 'Item'}`)
                  .join(', ');
              }
            } catch {}

            const emailPayload = buildOrderDecisionEmail({
              decision: 'accepted',
              kind: 'food_order',
              id: order.id,
              customerName: order.customer_name || 'Customer',
              amount: Number(order.total_amount || 0),
              summaryLine: itemsSummary,
              addressLine: order.delivery_address || 'Store Pickup',
              paymentNote: `${String(order.payment_method || 'UPI').toUpperCase()} • ${String(order.payment_status || 'pending').toUpperCase()}`,
              brandName: env.COMPANY_NAME,
              helpline: env.CONTACT_PHONE,
            });

            const emailResult = await sendTransactionalEmail(env, {
              to: order.customer_email,
              ...emailPayload,
            });

            const customerConfirmation = {
              sentToPhone: order.customer_phone,
              sentToEmail: order.customer_email,
              dispatchedAt: now,
              type: 'owner_approved_to_customer',
              emailSent: emailResult.sent,
              emailProvider: emailResult.provider,
              emailMessageId: emailResult.messageId,
              emailError: emailResult.error,
              message: `[MR BUN CONFIRMED] Dear ${order.customer_name}, your order #${order.id} (₹${order.total_amount}) is APPROVED by Owner! Kitchen started food preparation. Helpline: 9476088111.`
            };

            await env.DB.prepare(`
              UPDATE orders SET 
                order_status = 'confirmed',
                customer_confirmation_json = ?,
                approved_at = ?,
                approved_by = ?,
                updated_at = ?
              WHERE id = ?
            `).bind(
              JSON.stringify(customerConfirmation),
              now,
              'Mr Bun Kitchen Owner (9476088111)',
              now,
              orderId
            ).run();

            ctx?.waitUntil?.(sendMsg91OrderSms(env, order.customer_phone, orderId, order.total_amount || 0, 'Confirmed'));

            return jsonResponse({
              success: true,
              message: emailResult.sent
                ? `Order #${orderId} approved. Confirmation email sent to ${order.customer_email}.`
                : `Order #${orderId} approved. Email skipped: ${emailResult.error}`,
              customerConfirmation,
              emailDelivery: emailResult,
            });
          }
          return jsonResponse({ success: false, message: 'No D1 connection' }, 500);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // PATCH Order Status: update kitchen stage (or send rejection email when cancelled/rejected)
      if (url.pathname.endsWith('/status') && (request.method === 'PATCH' || request.method === 'POST')) {
        const auth = await requireAuth(request, env, ['admin', 'manager', 'waiter', 'delivery_partner']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const orderId = parts[parts.length - 2];
          const body: any = await request.json();

          // Enforce strict ownership and stage allowlist when caller is a delivery_partner
          if (auth.user.role === 'delivery_partner' && env.DB) {
            if (body.paymentStatus !== undefined) {
              return jsonResponse({ success: false, error: 'Delivery partners cannot modify payment status directly.' }, 403);
            }
            if (body.status && body.status !== 'out_for_delivery' && body.status !== 'delivered') {
              return jsonResponse({ success: false, error: 'Delivery partners can only update status to out_for_delivery or delivered.' }, 403);
            }
            const cleanPhone = String(auth.user.phone || '').replace(/\D/g, '').slice(-10);
            const partnerRow: any = await env.DB.prepare(
              'SELECT id FROM delivery_partners WHERE user_id = ? OR phone = ? LIMIT 1'
            ).bind(auth.user.id || '', cleanPhone).first();
            const orderOwnerRow: any = await env.DB.prepare(
              'SELECT assigned_partner_id FROM orders WHERE id = ? LIMIT 1'
            ).bind(orderId).first();
            if (!orderOwnerRow) {
              return jsonResponse({ success: false, error: 'Order not found.' }, 404);
            }
            if (!partnerRow || orderOwnerRow.assigned_partner_id !== partnerRow.id) {
              return jsonResponse({ success: false, error: 'Forbidden: Order is not assigned to your partner account.' }, 403);
            }
          }

          if (env.DB && body.status) {
            const now = new Date().toISOString();
            const isRejectedOrCancelled = body.status === 'cancelled' || body.status === 'rejected';

            if (isRejectedOrCancelled) {
              const order: any = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
              let customerConfirmation: any = undefined;
              let emailResult: EmailSendResult = { sent: false, error: 'Order not found' };

              if (order) {
                const isPaid = order.payment_status === 'paid';
                const nextPaymentStatus = isPaid ? 'refund_pending' : (order.payment_status || 'pending');

                let itemsSummary = 'Mr Bun & Brew order';
                try {
                  const parsedItems = JSON.parse(order.items_json || '[]');
                  if (Array.isArray(parsedItems) && parsedItems.length > 0) {
                    itemsSummary = parsedItems
                      .map((it: any) => `${it.quantity || 1}x ${it.product?.name || it.name || 'Item'}`)
                      .join(', ');
                  }
                } catch {}

                const emailPayload = buildOrderDecisionEmail({
                  decision: 'rejected',
                  kind: 'food_order',
                  id: order.id,
                  customerName: order.customer_name || 'Customer',
                  amount: Number(order.total_amount || 0),
                  summaryLine: itemsSummary,
                  addressLine: order.delivery_address || 'Store Pickup',
                  paymentNote: `${String(order.payment_method || 'UPI').toUpperCase()} • ${String(nextPaymentStatus).toUpperCase()}`,
                  isPaidRefund: isPaid,
                  brandName: env.COMPANY_NAME,
                  helpline: env.CONTACT_PHONE,
                });

                emailResult = await sendTransactionalEmail(env, {
                  to: order.customer_email,
                  ...emailPayload,
                });

                customerConfirmation = {
                  sentToPhone: order.customer_phone,
                  sentToEmail: order.customer_email,
                  dispatchedAt: now,
                  type: 'owner_rejected_to_customer',
                  emailSent: emailResult.sent,
                  emailProvider: emailResult.provider,
                  emailMessageId: emailResult.messageId,
                  emailError: emailResult.error,
                  message: `[MR BUN DECLINED] Dear ${order.customer_name}, your order #${order.id} could not be accepted.${isPaid ? ' Refund initiated within 6 working days.' : ''} Helpline: 9476088111.`,
                };

                await env.DB.prepare(
                  'UPDATE orders SET order_status = ?, payment_status = ?, customer_confirmation_json = ?, updated_at = ? WHERE id = ?'
                )
                  .bind(body.status, nextPaymentStatus, JSON.stringify(customerConfirmation), now, orderId)
                  .run();

                ctx?.waitUntil?.(sendMsg91OrderSms(env, order.customer_phone, orderId, order.total_amount || 0, 'Declined'));
              }

              return jsonResponse({
                success: true,
                message: emailResult.sent
                  ? `Order #${orderId} declined. Rejection email sent to ${order?.customer_email}.`
                  : `Order #${orderId} updated to ${body.status}.`,
                customerConfirmation,
                emailDelivery: emailResult,
              });
            }

            await env.DB.prepare(
              'UPDATE orders SET order_status = COALESCE(?, order_status), payment_status = COALESCE(?, payment_status), updated_at = ? WHERE id = ?'
            )
              .bind(body.status || null, body.paymentStatus || null, now, orderId)
              .run();
          } else if (env.DB && body.paymentStatus) {
            const now = new Date().toISOString();
            await env.DB.prepare('UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?')
              .bind(body.paymentStatus, now, orderId)
              .run();
          }

          return jsonResponse({
            success: true,
            message: `Order #${orderId} updated${body.status ? ` to ${body.status}` : ''}${body.paymentStatus ? ` (Payment: ${body.paymentStatus})` : ''}`
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // DELETE Order: remove order from D1 (Admin / Manager only)
      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const orderId = url.pathname.replace('/api/orders/', '').replace(/\/$/, '').trim();
          if (!orderId) {
            return jsonResponse({ success: false, error: 'Order ID is required.' }, 400);
          }
          if (env.DB) {
            await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(orderId).run();
          }
          return jsonResponse({ success: true, message: `Order #${orderId} deleted from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 6. PARTY ORDERS API: Bookings and Approvals in D1
    if (url.pathname === '/api/party' || url.pathname.startsWith('/api/party/')) {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        try {
          const email = url.searchParams.get('email');
          const phone = url.searchParams.get('phone');

          // If fetching all party bookings, require staff/admin
          if (!email && !phone) {
            const auth = await requireAuth(request, env, ['admin', 'manager']);
            if (auth.response) return auth.response;
          }

          if (env.DB) {
            let stmt;
            if (email) {
              stmt = env.DB.prepare('SELECT * FROM party_orders WHERE email = ? ORDER BY created_at DESC LIMIT 50').bind(email);
            } else if (phone) {
              const cleanPhone = phone.replace(/\D/g, '').slice(-10);
              stmt = env.DB.prepare('SELECT * FROM party_orders WHERE phone = ? OR phone = ? ORDER BY created_at DESC LIMIT 50').bind(phone, cleanPhone);
            } else {
              stmt = env.DB.prepare('SELECT * FROM party_orders ORDER BY created_at DESC LIMIT 50');
            }
            const { results } = await stmt.all();
            const mapped = (results || []).map((r: any) => ({
              id: r.id,
              userId: r.user_id,
              fullName: r.full_name,
              phone: r.phone,
              email: r.email,
              eventType: r.event_type,
              guestCount: r.guest_count,
              eventDate: r.event_date,
              eventTime: r.event_time,
              venueAddress: r.venue_address,
              packageName: r.package_selected,
              customizedItems: r.customized_items_json ? JSON.parse(r.customized_items_json) : [],
              budgetEstimate: r.budget_estimate,
              paymentMethod: r.payment_method,
              paymentStatus: r.payment_status,
              specialNotes: r.special_notes,
              status: r.status,
              adminNotification: r.admin_notification_json ? JSON.parse(r.admin_notification_json) : undefined,
              customerConfirmation: r.customer_confirmation_json ? JSON.parse(r.customer_confirmation_json) : undefined,
              approvedAt: r.approved_at,
              approvedBy: r.approved_by,
              createdAt: r.created_at
            }));

            return jsonResponse({ success: true, partyBookings: mapped });
          }
          return jsonResponse({ success: true, partyBookings: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'POST' && url.pathname === '/api/party') {
        try {
          const body: any = await request.json();
          const partyId = body.id || ('PARTY-' + Math.floor(100 + Math.random() * 900));
          const now = new Date().toISOString();

          const adminNotification = {
            sentToPhone: '9476088111',
            sentToEmail: 'contact@mrbun.in',
            dispatchedAt: now,
            type: 'order_placed_to_owner',
            message: `[NEW MR BUN PARTY BOOKING #${partyId}] ${body.fullName} (${body.phone}) booked ${body.eventType} for ${body.guestCount} guests. Est: ₹${body.budgetEstimate}. STATUS: PENDING OWNER APPROVAL.`
          };

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO party_orders (
                id, user_id, full_name, phone, email, event_type, guest_count,
                event_date, event_time, venue_address, package_selected,
                customized_items_json, budget_estimate, payment_method, payment_status,
                special_notes, status, admin_notification_json, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              partyId,
              body.userId || null,
              body.fullName,
              body.phone,
              body.email,
              body.eventType,
              body.guestCount,
              body.eventDate,
              body.eventTime,
              body.venueAddress,
              body.packageName || null,
              JSON.stringify(body.customizedItems || []),
              body.budgetEstimate || 0,
              body.paymentMethod || 'online',
              body.paymentStatus || (body.paymentMethod === 'cash_before_prep' ? 'pending' : 'paid'),
              body.specialNotes || body.customNotes || '',
              'pending',
              JSON.stringify(adminNotification),
              now
            ).run();
          }

          return jsonResponse({
            success: true,
            partyId,
            message: 'Party inquiry saved in D1. Catering manager notified at 9476088111.'
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }

      // Approve Party Booking (dispatches real Confirmation Email to user)
      if (url.pathname.endsWith('/approve') && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const partyId = parts[parts.length - 2];
          const now = new Date().toISOString();

          if (env.DB) {
            const booking: any = await env.DB.prepare('SELECT * FROM party_orders WHERE id = ?').bind(partyId).first();
            if (!booking) {
              return jsonResponse({ success: false, message: 'Party booking not found' }, 404);
            }

            const emailPayload = buildOrderDecisionEmail({
              decision: 'accepted',
              kind: 'party_booking',
              id: booking.id,
              customerName: booking.full_name || 'Guest',
              amount: Number(booking.budget_estimate || 0),
              summaryLine: `${booking.event_type} for ${booking.guest_count} guests (${booking.package_selected || 'Custom Feast'}) on ${booking.event_date} @ ${booking.event_time}`,
              addressLine: booking.venue_address || 'Port Blair',
              paymentNote: `${String(booking.payment_method || 'ONLINE').toUpperCase()} • ${String(booking.payment_status || 'pending').toUpperCase()}`,
              brandName: env.COMPANY_NAME,
              helpline: env.CONTACT_PHONE,
            });

            const emailResult = await sendTransactionalEmail(env, {
              to: booking.email,
              ...emailPayload,
            });

            const customerConfirmation = {
              sentToPhone: booking.phone,
              sentToEmail: booking.email,
              dispatchedAt: now,
              type: 'owner_approved_to_customer',
              emailSent: emailResult.sent,
              emailProvider: emailResult.provider,
              emailMessageId: emailResult.messageId,
              emailError: emailResult.error,
              message: `[MR BUN PARTY CONFIRMED] Dear ${booking.full_name}, your party booking #${booking.id} (${booking.event_type} for ${booking.guest_count} guests) is APPROVED! Helpline: 9476088111.`
            };

            await env.DB.prepare(`
              UPDATE party_orders SET 
                status = 'confirmed',
                customer_confirmation_json = ?,
                approved_at = ?,
                approved_by = ?
              WHERE id = ?
            `).bind(
              JSON.stringify(customerConfirmation),
              now,
              'Mr Bun Catering Desk (9476088111)',
              partyId
            ).run();

            return jsonResponse({
              success: true,
              message: emailResult.sent
                ? `Party #${partyId} approved. Confirmation email sent to ${booking.email}.`
                : `Party #${partyId} approved. Email skipped: ${emailResult.error}`,
              customerConfirmation,
              emailDelivery: emailResult,
            });
          }
          return jsonResponse({ success: false, message: 'No D1 connection' }, 500);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // Reject Party Booking: sets status = 'rejected', marks paid bookings for 6-working-day refund, & emails customer
      if (url.pathname.endsWith('/reject') && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const partyId = parts[parts.length - 2];
          const now = new Date().toISOString();
          if (env.DB) {
            const existing: any = await env.DB.prepare('SELECT * FROM party_orders WHERE id = ?').bind(partyId).first();
            if (!existing) {
              return jsonResponse({ success: false, error: 'Party booking not found' }, 404);
            }
            const isPaid = existing.payment_status === 'paid';
            const nextPaymentStatus = isPaid ? 'refund_pending' : (existing.payment_status || 'pending');

            const emailPayload = buildOrderDecisionEmail({
              decision: 'rejected',
              kind: 'party_booking',
              id: existing.id,
              customerName: existing.full_name || 'Guest',
              amount: Number(existing.budget_estimate || 0),
              summaryLine: `${existing.event_type} for ${existing.guest_count} guests (${existing.package_selected || 'Custom Feast'}) on ${existing.event_date} @ ${existing.event_time}`,
              addressLine: existing.venue_address || 'Port Blair',
              paymentNote: `${String(existing.payment_method || 'ONLINE').toUpperCase()} • ${String(nextPaymentStatus).toUpperCase()}`,
              isPaidRefund: isPaid,
              brandName: env.COMPANY_NAME,
              helpline: env.CONTACT_PHONE,
            });

            const emailResult = await sendTransactionalEmail(env, {
              to: existing.email,
              ...emailPayload,
            });

            const customerConfirmation = {
              sentToPhone: existing.phone,
              sentToEmail: existing.email,
              dispatchedAt: now,
              type: 'owner_rejected_to_customer',
              emailSent: emailResult.sent,
              emailProvider: emailResult.provider,
              emailMessageId: emailResult.messageId,
              emailError: emailResult.error,
              message: `[MR BUN PARTY REJECTED] Dear ${existing.full_name}, your party booking #${existing.id} was declined.${isPaid ? ' Refund initiated within 6 working days.' : ''} Helpline: 9476088111.`,
            };

            await env.DB.prepare(
              'UPDATE party_orders SET status = ?, payment_status = ?, customer_confirmation_json = ? WHERE id = ?'
            )
              .bind('rejected', nextPaymentStatus, JSON.stringify(customerConfirmation), partyId)
              .run();

            return jsonResponse({
              success: true,
              status: 'rejected',
              paymentStatus: nextPaymentStatus,
              customerConfirmation,
              emailDelivery: emailResult,
              message: nextPaymentStatus === 'refund_pending'
                ? `Party #${partyId} rejected. Refund will be processed within 6 working days.`
                : `Party #${partyId} rejected.`
            });
          }
          return jsonResponse({ success: false, message: 'No D1 connection' }, 500);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // Update Party Status
      if (url.pathname.endsWith('/status') && (request.method === 'PATCH' || request.method === 'POST')) {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const partyId = parts[parts.length - 2];
          const body: any = await request.json();

          if (env.DB && (body.status || body.paymentStatus)) {
            await env.DB.prepare(
              'UPDATE party_orders SET status = COALESCE(?, status), payment_status = COALESCE(?, payment_status) WHERE id = ?'
            )
              .bind(body.status || null, body.paymentStatus || null, partyId)
              .run();
          }

          return jsonResponse({
            success: true,
            message: `Party #${partyId} updated${body.status ? ` to ${body.status}` : ''}${body.paymentStatus ? ` (Payment: ${body.paymentStatus})` : ''}`
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // DELETE Party Booking: remove party order from D1 (Admin / Manager only)
      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const partyId = url.pathname.replace(/\/+$/, '').split('/').pop();
          if (!partyId || partyId === 'party') {
            return jsonResponse({ success: false, error: 'Party booking ID is required' }, 400);
          }
          if (env.DB) {
            await env.DB.prepare('DELETE FROM party_orders WHERE id = ?').bind(partyId).run();
          }
          return jsonResponse({ success: true, message: `Party #${partyId} deleted` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 6b. CELEBRATION PACKAGES API (CRUD in Cloudflare D1)
    if (url.pathname === '/api/packages' || url.pathname.startsWith('/api/packages/')) {
      await ensureTables(env.DB);

      if (url.pathname.startsWith('/api/packages/') && url.pathname.endsWith('/image') && request.method === 'GET') {
        try {
          const id = decodeURIComponent(
            url.pathname.slice('/api/packages/'.length, -'/image'.length)
          ).replace(/\/+$/, '').trim();
          if (!id || !env.DB) {
            return new Response('Image not found', { status: 404, headers: CORS_HEADERS });
          }
          const row: any = await env.DB.prepare('SELECT image FROM party_packages WHERE id = ?').bind(id).first();
          return serveDataImageResponse(request, row?.image);
        } catch (err: any) {
          return new Response(err?.message || 'Error loading image', { status: 500, headers: CORS_HEADERS });
        }
      }

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const imgExpr = `CASE WHEN length(image) > 8192 AND image LIKE 'data:%' THEN '/api/packages/' || id || '/image?v=' || length(image) ELSE image END as image`;
            const { results } = await env.DB.prepare(
              `SELECT id, title, tagline, min_guests, price, price_type, badge, ${imgExpr}, includes_json, recommended_for, popular_items_json FROM party_packages ORDER BY created_at ASC`
            ).all();
            const mapped = (results || []).map((r: any) => {
              const numericPrice = Number(r.price) || 299;
              return {
                id: r.id,
                title: r.title,
                tagline: r.tagline || '',
                minGuests: Number(r.min_guests) || 10,
                price: numericPrice,
                priceType: (r.price_type || 'per_plate') as 'per_plate' | 'fixed',
                pricePerGuest: numericPrice,
                badge: r.badge || '',
                image: r.image,
                includes: r.includes_json ? JSON.parse(r.includes_json) : [],
                recommendedFor: r.recommended_for || '',
                popularItems: r.popular_items_json ? JSON.parse(r.popular_items_json) : []
              };
            });
            return jsonResponse({ success: true, packages: mapped });
          }
          return jsonResponse({ success: true, packages: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, packages: [] }, 500);
        }
      }

      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const p: any = await request.json();
          const pkgId = (p.id || `pkg-${Date.now()}`).toString().trim();
          const rawPrice = Number(p.price ?? p.pricePerGuest);
          const finalPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 299;
          const minGuests = Math.max(1, Number(p.minGuests) || 10);
          const priceType = p.priceType === 'fixed' ? 'fixed' : 'per_plate';
          const pkgImage = p.image || '/logo.png';
          const includesList = Array.isArray(p.includes)
            ? p.includes.map((item: any) => String(item).trim()).filter(Boolean)
            : [];
          const popularItemsList = Array.isArray(p.popularItems)
            ? p.popularItems.map((item: any) => String(item).trim()).filter(Boolean)
            : [];

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO party_packages (
                id, title, tagline, min_guests, price, price_type,
                badge, image, includes_json, recommended_for, popular_items_json
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                tagline = excluded.tagline,
                min_guests = excluded.min_guests,
                price = excluded.price,
                price_type = excluded.price_type,
                badge = excluded.badge,
                image = excluded.image,
                includes_json = excluded.includes_json,
                recommended_for = excluded.recommended_for,
                popular_items_json = excluded.popular_items_json
            `).bind(
              pkgId,
              (p.title || 'Celebration Feast').toString().trim(),
              (p.tagline || '').toString(),
              minGuests,
              finalPrice,
              priceType,
              (p.badge || '').toString(),
              pkgImage,
              JSON.stringify(includesList),
              (p.recommendedFor || '').toString(),
              JSON.stringify(popularItemsList)
            ).run();
          }

          const savedPackage = {
            id: pkgId,
            title: (p.title || 'Celebration Feast').toString().trim(),
            tagline: (p.tagline || '').toString(),
            minGuests,
            price: finalPrice,
            priceType,
            pricePerGuest: finalPrice,
            badge: (p.badge || '').toString(),
            image: toImageEndpointIfLarge('/api/packages', pkgId, pkgImage),
            includes: includesList,
            recommendedFor: (p.recommendedFor || '').toString(),
            popularItems: popularItemsList
          };

          return jsonResponse({ success: true, package: savedPackage }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/packages/', '').trim();
          if (id && env.DB) {
            await env.DB.prepare('DELETE FROM party_packages WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Package ${id} removed from D1.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 6c. FRANCHISE MODELS API (CRUD in Cloudflare D1)
    if (url.pathname === '/api/franchise-models' || url.pathname.startsWith('/api/franchise-models/')) {
      await ensureTables(env.DB);

      if (request.method === 'GET') {
        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM franchise_models ORDER BY order_index ASC, created_at ASC').all();
            const mapped = (results || []).map((r: any) => ({
              id: r.id,
              title: r.title,
              badge: r.badge || '',
              area: r.area,
              investment: r.investment,
              roi: r.roi,
              desc: r.description,
              highlights: r.highlights_json ? JSON.parse(r.highlights_json) : [],
              orderIndex: r.order_index ?? 0,
              isActive: r.is_active === 1 || r.is_active === true
            }));
            return jsonResponse({ success: true, models: mapped });
          }
          return jsonResponse({ success: true, models: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, models: [] }, 500);
        }
      }

      if (request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'employee']);
        if (auth.response) return auth.response;

        try {
          const m: any = await request.json();
          const modelId = m.id || `fran-model-${Date.now()}`;
          const highlightsJson = JSON.stringify(Array.isArray(m.highlights) ? m.highlights : []);
          const isActiveInt = m.isActive === false ? 0 : 1;
          const orderIndex = typeof m.orderIndex === 'number' ? m.orderIndex : 0;

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO franchise_models (
                id, title, badge, area, investment, roi, description, highlights_json, order_index, is_active
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                badge = excluded.badge,
                area = excluded.area,
                investment = excluded.investment,
                roi = excluded.roi,
                description = excluded.description,
                highlights_json = excluded.highlights_json,
                order_index = excluded.order_index,
                is_active = excluded.is_active
            `).bind(
              modelId,
              m.title || 'Franchise Format',
              m.badge || '',
              m.area || '',
              m.investment || '',
              m.roi || '',
              m.desc || '',
              highlightsJson,
              orderIndex,
              isActiveInt
            ).run();
          }

          return jsonResponse({ success: true, model: { ...m, id: modelId } }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      if (request.method === 'DELETE') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/franchise-models/', '').replace('/api/franchise-models', '').trim() || url.searchParams.get('id');
          if (id && env.DB) {
            await env.DB.prepare('DELETE FROM franchise_models WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: `Franchise model ${id} deleted.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 7. FRANCHISE APPLICATION API
    if (url.pathname === '/api/franchise' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const refId = 'FRAN-' + Math.floor(1000 + Math.random() * 9000);

        if (env.DB) {
          await env.DB.prepare(`
            INSERT INTO franchise_applications (
              id, full_name, phone, email, city, state, model_interested,
              investment_budget, has_property, property_area, prior_experience, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            refId,
            body.fullName,
            body.phone,
            body.email || null,
            body.city,
            body.state || null,
            body.modelInterested || 'Express Hub',
            body.investmentBudget || null,
            body.hasProperty || null,
            body.propertyArea || null,
            body.priorExperience || null,
            'new_inquiry'
          ).run();
        }

        return jsonResponse({
          success: true,
          referenceId: refId,
          message: 'Franchise inquiry saved in D1. Franchise Head will call at 9476088111.'
        }, 201);
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 400);
      }
    }

    // 7b. CONTACT & DIRECT INQUIRIES API
    if (url.pathname === '/api/contact' || url.pathname.startsWith('/api/contact/')) {
      await ensureTables(env.DB);

      // GET All Inquiries (Admin / Manager only)
      if (request.method === 'GET') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          if (env.DB) {
            const { results } = await env.DB.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100').all();
            const formatted = (results || []).map((r: any) => ({
              id: r.id,
              name: r.name,
              phone: r.phone,
              email: r.email,
              subject: r.subject,
              message: r.message,
              sentToEmail: r.sent_to_email || 'contact@mrbun.in',
              status: r.status || 'new',
              createdAt: r.created_at
            }));
            return jsonResponse({ success: true, messages: formatted });
          }
          return jsonResponse({ success: true, messages: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, messages: [] }, 200);
        }
      }

      // POST Submit New Inquiry
      if (request.method === 'POST') {
        try {
          const body: any = await request.json();
          const contactId = 'MSG-' + Math.floor(10000 + Math.random() * 90000);
          const targetEmail = body.sentToEmail || 'contact@mrbun.in';

          if (!body.name || !body.phone || !body.message) {
            return jsonResponse({ success: false, error: 'Name, contact phone, and message are required.' }, 400);
          }

          if (env.DB) {
            await env.DB.prepare(`
              INSERT INTO contact_messages (
                id, name, phone, email, subject, message, sent_to_email, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              contactId,
              body.name,
              body.phone,
              body.email || null,
              body.subject || 'General Inquiry',
              body.message,
              targetEmail,
              'new'
            ).run();
          }

          return jsonResponse({
            success: true,
            id: contactId,
            sentToEmail: targetEmail,
            message: 'Message delivered to contact@mrbun.in. Our team will contact you soon.'
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }

      // PUT Update Status (Admin / Manager only)
      if (request.method === 'PUT') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          const msgId = url.pathname.split('/').pop();
          const body: any = await request.json();
          if (env.DB && msgId) {
            await env.DB.prepare('UPDATE contact_messages SET status = ? WHERE id = ?')
              .bind(body.status || 'contacted', msgId).run();
          }
          return jsonResponse({ success: true, message: 'Status updated' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 400);
        }
      }
    }

    // 8. MSG91 OTP AUTHENTICATION & USER MANAGEMENT API
    // 8a. SEND OTP (MSG91 integration with resilient dev fallback)
    if (url.pathname === '/api/auth/send-otp' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const rawPhone = body.phone || '';
        const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);

        if (cleanPhone.length !== 10) {
          return jsonResponse({ success: false, error: 'Please enter a valid 10-digit Indian mobile number.' }, 400);
        }

        // Fetch settings for dynamic MSG91 credentials
        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        const authKey = env.MSG91_AUTHKEY || env.MSG91_AUTH_KEY || currentSettings.msg91_auth_key || '';
        const templateId = env.MSG91_TEMPLATE_ID || currentSettings.msg91_template_id || '';
        const widgetId = env.MSG91_WIDGET_ID || currentSettings.msg91_widget_id || DEFAULT_SETTINGS.msg91WidgetId || '';
        const tokenAuth = env.MSG91_TOKEN_AUTH || currentSettings.msg91_token_auth || DEFAULT_SETTINGS.msg91TokenAuth || '';

        // Generate 4-digit OTP code
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes validity
        const otpId = `otp-${Date.now()}`;

        // Store OTP in Cloudflare D1
        if (env.DB) {
          await env.DB.prepare(`
            INSERT INTO otp_verifications (id, phone, otp, expires_at, verified)
            VALUES (?, ?, ?, ?, 0)
          `).bind(otpId, cleanPhone, otp, expiresAt).run();
        }

        let sentViaMsg91 = false;
        let msg91Response: any = null;

        // Priority 1: MSG91 OTP Widget API (using widgetId and tokenAuth)
        if (widgetId && tokenAuth) {
          try {
            const widgetRes = await fetch('https://api.msg91.com/api/v5/widget/sendOtp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                widgetId,
                tokenAuth,
                identifier: `91${cleanPhone}`
              })
            });
            msg91Response = await widgetRes.json();
            if (msg91Response?.type === 'success' || msg91Response?.message?.toLowerCase?.()?.includes?.('success') || msg91Response?.type !== 'error') {
              sentViaMsg91 = true;
            }
          } catch (e: any) {
            console.error('MSG91 Widget send error:', e);
          }
        }

        // Priority 2: Direct MSG91 v5 OTP API (if authKey provided)
        if (!sentViaMsg91 && authKey) {
          try {
            const msg91Url = new URL('https://control.msg91.com/api/v5/otp');
            msg91Url.searchParams.set('mobile', `91${cleanPhone}`);
            msg91Url.searchParams.set('authkey', authKey);
            msg91Url.searchParams.set('otp', otp);
            msg91Url.searchParams.set('otp_expiry', '10');
            if (templateId) {
              msg91Url.searchParams.set('template_id', templateId);
            }

            const res = await fetch(msg91Url.toString(), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' }
            });
            msg91Response = await res.json();
            sentViaMsg91 = true;
          } catch (e: any) {
            console.error('MSG91 send error:', e);
          }
        }

        // Production Response: Validate with actual API
        if (sentViaMsg91) {
          return jsonResponse({
            success: true,
            message: `OTP sent to +91 ${cleanPhone} via MSG91 SMS.`,
            phone: cleanPhone,
            sentViaMsg91: true,
            devOtp: isLocalhost ? otp : undefined
          });
        }

        // In Production: If MSG91 failed, return exact MSG91 feedback
        if (!isLocalhost) {
          const errorMsg = msg91Response?.message || (
            !authKey && !widgetId
              ? 'MSG91 credentials not configured. Please enter your MSG91 Auth Key & Template ID in Admin Portal -> Store Settings.'
              : 'Failed to send SMS via MSG91. Please verify MSG91 balance, Auth Key, or Template ID.'
          );
          return jsonResponse({
            success: false,
            error: errorMsg,
            msg91Details: msg91Response
          }, 400);
        }

        // Local Development Fallback: allow testing without live SMS
        return jsonResponse({
          success: true,
          message: `[DEV MODE] OTP generated for +91 ${cleanPhone}.`,
          phone: cleanPhone,
          devOtp: otp,
          sentViaMsg91: false,
          isDevMode: true
        });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 8b. VERIFY OTP
    if (url.pathname === '/api/auth/verify-otp' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const { phone, otp, reqId } = await request.json() as any;
        const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
        const cleanOtp = (otp || '').toString().trim();

        if (!cleanPhone || !cleanOtp) {
          return jsonResponse({ success: false, error: 'Phone number and OTP code are required.' }, 400);
        }

        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        const authKey = env.MSG91_AUTHKEY || env.MSG91_AUTH_KEY || currentSettings.msg91_auth_key || '';
        const widgetId = env.MSG91_WIDGET_ID || currentSettings.msg91_widget_id || DEFAULT_SETTINGS.msg91WidgetId || '';
        const tokenAuth = env.MSG91_TOKEN_AUTH || currentSettings.msg91_token_auth || DEFAULT_SETTINGS.msg91TokenAuth || '';

        let verified = false;

        // Verify with MSG91 Widget verifyOtp API if widgetId and tokenAuth are present
        if (widgetId && tokenAuth) {
          try {
            const verifyWidgetRes = await fetch('https://api.msg91.com/api/v5/widget/verifyOtp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                widgetId,
                tokenAuth,
                identifier: `91${cleanPhone}`,
                otp: cleanOtp,
                ...(reqId ? { reqId } : {})
              })
            });
            const widgetData: any = await verifyWidgetRes.json();
            if (widgetData?.type === 'success' || (widgetData?.message && widgetData.message.toLowerCase().includes('verified'))) {
              verified = true;
            }
          } catch (e) {
            console.error('MSG91 Widget verify error:', e);
          }
        }

        // Verify with MSG91 live API if authKey is configured
        if (!verified && authKey) {
          try {
            const verifyUrl = new URL('https://control.msg91.com/api/v5/otp/verify');
            verifyUrl.searchParams.set('mobile', `91${cleanPhone}`);
            verifyUrl.searchParams.set('otp', cleanOtp);
            verifyUrl.searchParams.set('authkey', authKey);

            const res = await fetch(verifyUrl.toString(), { method: 'GET' });
            const data: any = await res.json();
            if (data.type === 'success' || (data.message && data.message.toLowerCase().includes('verified'))) {
              verified = true;
            }
          } catch (e) {
            console.error('MSG91 verify error:', e);
          }
        }

        // Database verification (OTP dispatched and stored in D1)
        if (!verified && env.DB) {
          const record: any = await env.DB.prepare(`
            SELECT * FROM otp_verifications 
            WHERE phone = ? AND otp = ? AND expires_at > ?
            ORDER BY created_at DESC LIMIT 1
          `).bind(cleanPhone, cleanOtp, Date.now()).first();

          if (record) {
            verified = true;
          }
        }

        // Demo fallback - ONLY permitted on localhost / local development
        if (!verified && isLocalhost && (cleanOtp === '1234' || cleanPhone === '9876543210')) {
          verified = true;
        }

        if (verified) {
          if (env.DB) {
            await env.DB.prepare('UPDATE otp_verifications SET verified = 1 WHERE phone = ?').bind(cleanPhone).run();
          }
          return jsonResponse({
            success: true,
            verified: true,
            message: 'Mobile phone number verified successfully!'
          });
        }

        return jsonResponse({ success: false, error: 'Invalid or expired OTP code. Please try again.' }, 400);
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 8c. USER LOGIN (Supports Phone or Email + Password)
    if (url.pathname === '/api/users/login' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const rawIdentifier = (body.identifier || body.email || body.phone || '').trim();
        const password = body.password || '';
        const normalized = rawIdentifier.toLowerCase();
        const cleanPhone = rawIdentifier.replace(/\D/g, '').slice(-10);

        if (!password) {
          return jsonResponse({ success: false, error: 'Password is required to log in.' }, 400);
        }

        if (env.DB) {
          const user: any = await env.DB.prepare(`
            SELECT * FROM users 
            WHERE LOWER(email) = ? OR (phone != '' AND phone = ?) OR (phone != '' AND phone = ?)
            LIMIT 1
          `).bind(normalized, rawIdentifier, cleanPhone).first();

          if (user) {
            const passwordMatches = await verifyPassword(password, user.password_hash);
            if (passwordMatches) {
              // Transparent migration: Rehash legacy unhashed password to PBKDF2-SHA256
              if (!user.password_hash.startsWith('pbkdf2_sha256$')) {
                const newHash = await hashPassword(password);
                try {
                  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(newHash, user.id).run();
                } catch {}
              }

              const userObj = {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone || '9476088111',
                address: user.address || '',
                avatarUrl: user.avatar_url || '',
                role: user.role || 'customer',
                assignedOutlet: user.assigned_outlet || 'All Outlets',
                status: user.status || 'active'
              };

              const token = await generateToken({
                sub: user.id,
                email: user.email,
                phone: user.phone,
                role: userObj.role,
                name: user.name
              }, getJwtSecret(env));

              return jsonResponse({
                success: true,
                user: userObj,
                token
              });
            }
          }
        }

        // Master Admin fallback authentication
        const defaultAdminPassword = env.ADMIN_DEFAULT_PASSWORD || 'admin123';
        if ((normalized === 'admin@mrbun.in' || cleanPhone === '9476088111') && password === defaultAdminPassword) {
          const adminUser = {
            id: 'usr-admin',
            name: 'Mr Bun Master Admin',
            email: 'admin@mrbun.in',
            phone: '9476088111',
            avatarUrl: '/logo.png',
            role: 'admin',
            assignedOutlet: 'All Outlets',
            status: 'active'
          };
          const token = await generateToken({
            sub: adminUser.id,
            email: adminUser.email,
            phone: adminUser.phone,
            role: adminUser.role,
            name: adminUser.name
          }, getJwtSecret(env));

          return jsonResponse({
            success: true,
            user: adminUser,
            token
          });
        }

        return jsonResponse({ success: false, error: 'Invalid mobile number/email or password.' }, 401);
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 500);
      }
    }

    // 8d. USER REGISTRATION (Requires Name, Password & Phone authenticated via MSG91)
    if (url.pathname === '/api/users/register' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const name = (body.name || '').trim();
        const password = (body.password || '').trim();
        const rawPhone = (body.phone || '').trim();
        const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
        const email = (body.email || `${cleanPhone}@mrbun.in`).trim().toLowerCase();
        const address = (body.address || '').trim();
        const otp = body.otp ? body.otp.toString().trim() : '';

        if (!name) {
          return jsonResponse({ success: false, error: 'Please enter your full name.' }, 400);
        }
        if (cleanPhone.length !== 10) {
          return jsonResponse({ success: false, error: 'Please enter a valid 10-digit mobile number.' }, 400);
        }
        if (!password || password.length < 4) {
          return jsonResponse({ success: false, error: 'Password must be at least 4 characters.' }, 400);
        }

        // If an OTP was provided during registration, verify it
        if (otp) {
          let otpOk = false;
          if (env.DB) {
            const record: any = await env.DB.prepare(`
              SELECT * FROM otp_verifications 
              WHERE phone = ? AND otp = ?
              ORDER BY created_at DESC LIMIT 1
            `).bind(cleanPhone, otp).first();
            if (record) {
              otpOk = true;
            }
          }
          if (!otpOk && isLocalhost && (otp === '1234' || cleanPhone === '9876543210')) {
            otpOk = true;
          }
          if (!otpOk) {
            return jsonResponse({ success: false, error: 'Invalid or expired phone verification OTP.' }, 400);
          }
        }

        const hashedPassword = await hashPassword(password);

        // Check if user already exists with this phone
        if (env.DB) {
          const existing: any = await env.DB.prepare(`
            SELECT * FROM users WHERE phone = ? OR LOWER(email) = ? LIMIT 1
          `).bind(cleanPhone, email).first();

          if (existing) {
            // Update password & details and log in
            await env.DB.prepare(`
              UPDATE users SET name = ?, password_hash = ?, address = ? WHERE id = ?
            `).bind(name, hashedPassword, address || existing.address || '', existing.id).run();

            const userObj = {
              id: existing.id,
              name,
              email: existing.email,
              phone: cleanPhone,
              address: address || existing.address || '',
              role: existing.role || 'customer'
            };

            const token = await generateToken({
              sub: userObj.id,
              email: userObj.email,
              phone: userObj.phone,
              role: userObj.role,
              name: userObj.name
            }, getJwtSecret(env));

            return jsonResponse({
              success: true,
              user: userObj,
              token,
              message: 'Account updated & authenticated successfully.'
            });
          }
        }

        // Create new registered user
        const userId = 'usr-' + Date.now();
        if (env.DB) {
          await env.DB.prepare(`
            INSERT INTO users (id, name, email, phone, password_hash, address, role)
            VALUES (?, ?, ?, ?, ?, ?, 'customer')
          `).bind(userId, name, email, cleanPhone, hashedPassword, address).run();
        }

        const userObj = {
          id: userId,
          name,
          email,
          phone: cleanPhone,
          address,
          role: 'customer'
        };

        const token = await generateToken({
          sub: userObj.id,
          email: userObj.email,
          phone: userObj.phone,
          role: userObj.role,
          name: userObj.name
        }, getJwtSecret(env));

        return jsonResponse({
          success: true,
          user: userObj,
          token,
          message: 'Account registered and phone number verified successfully!'
        }, 201);
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message }, 400);
      }
    }

    // 8e. FORGOT PASSWORD RESET VIA OTP (Supports MSG91 Widget accessToken & server OTP fallback)
    if (url.pathname === '/api/auth/reset-password' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const accessToken = String(body.accessToken || '').trim();
        const otpCode = String(body.otp || '').trim();
        const newPassword = String(body.newPassword || '');
        const cleanPhone = String(body.phone || '').replace(/\D/g, '').slice(-10);

        if ((!accessToken && !otpCode) || !/^[6-9]\d{9}$/.test(cleanPhone) || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
          return jsonResponse({ success: false, error: 'Valid 10-digit mobile number, OTP verification, and strong password (min 8 chars with letters & numbers) are required' }, 400);
        }

        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        const authKey = env.MSG91_AUTHKEY || env.MSG91_AUTH_KEY || currentSettings.msg91_auth_key || '';
        const widgetId = env.MSG91_WIDGET_ID || currentSettings.msg91_widget_id || DEFAULT_SETTINGS.msg91WidgetId || '';
        const tokenAuth = env.MSG91_TOKEN_AUTH || currentSettings.msg91_token_auth || DEFAULT_SETTINGS.msg91TokenAuth || '';

        let otpVerified = false;
        let lastError = 'OTP verification failed or expired';

        if (accessToken) {
          if (!authKey) {
            return jsonResponse({ success: false, error: 'OTP service is not configured on the server. Please contact system admin or call 9476088111.' }, 500);
          }

          const verifyRes = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ authkey: authKey, 'access-token': accessToken }),
          });
          const verifyData: any = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && (verifyData.type === 'success' || verifyData.status === 'success')) {
            const tokenDigits = String(verifyData.message || '').replace(/\D/g, '');
            if (tokenDigits.length >= 10 && tokenDigits.slice(-10) !== cleanPhone) {
              return jsonResponse({ success: false, error: 'OTP token does not match this mobile number.' }, 401);
            }
            otpVerified = true;
          } else {
            lastError = verifyData.message || 'OTP verification failed or expired';
          }
        } else if (otpCode) {
          // 1. MSG91 Widget verifyOtp API
          if (widgetId && tokenAuth) {
            try {
              const verifyWidgetRes = await fetch('https://api.msg91.com/api/v5/widget/verifyOtp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  widgetId,
                  tokenAuth,
                  identifier: `91${cleanPhone}`,
                  otp: otpCode,
                }),
              });
              const widgetData: any = await verifyWidgetRes.json().catch(() => ({}));
              if (widgetData?.type === 'success' || widgetData?.message?.toLowerCase?.()?.includes?.('verified')) {
                otpVerified = true;
              }
            } catch {}
          }

          // 2. MSG91 direct OTP verify API
          if (!otpVerified && authKey) {
            try {
              const verifyUrl = new URL('https://control.msg91.com/api/v5/otp/verify');
              verifyUrl.searchParams.set('mobile', `91${cleanPhone}`);
              verifyUrl.searchParams.set('otp', otpCode);
              verifyUrl.searchParams.set('authkey', authKey);
              const res = await fetch(verifyUrl.toString(), { method: 'GET', headers: { authkey: authKey } });
              const data: any = await res.json().catch(() => ({}));
              if (data.type === 'success' || data.message?.toLowerCase?.()?.includes?.('verified')) {
                otpVerified = true;
              }
            } catch {}
          }

          // 3. D1 otp_verifications fallback (unexpired, unused record)
          if (!otpVerified && env.DB) {
            const record: any = await env.DB.prepare(`
              SELECT id FROM otp_verifications
              WHERE phone = ? AND otp = ? AND verified = 0 AND expires_at > ?
              ORDER BY created_at DESC LIMIT 1
            `).bind(cleanPhone, otpCode, Date.now()).first();
            if (record) {
              otpVerified = true;
              await env.DB.prepare('UPDATE otp_verifications SET verified = 1 WHERE id = ?').bind(record.id).run();
            }
          }

          // 4. Localhost dev fallback
          if (!otpVerified && isLocalhost && (otpCode === '1234' || cleanPhone === '9876543210')) {
            otpVerified = true;
          }
        }

        if (!otpVerified) {
          return jsonResponse({ success: false, error: lastError }, 401);
        }

        const existing: any = await env.DB.prepare(
          'SELECT id FROM users WHERE phone = ? OR phone = ? LIMIT 1'
        ).bind(cleanPhone, `91${cleanPhone}`).first();
        if (!existing) {
          return jsonResponse({ success: false, error: 'No account found with this mobile number. Please contact system admin or call 9476088111.' }, 404);
        }

        const hashed = await hashPassword(newPassword);
        await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(hashed, existing.id).run();
        return jsonResponse({ success: true, message: 'Password reset successfully! You can now sign in.' });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message || 'Failed to reset password' }, 500);
      }
    }

    if (url.pathname === '/api/auth/check-phone' && request.method === 'GET') {
      await ensureTables(env.DB);
      const rawPhone = (url.searchParams.get('phone') || '').replace(/\D/g, '').slice(-10);
      if (rawPhone.length !== 10) {
        return jsonResponse({ success: false, exists: false, error: 'Invalid phone number' }, 400);
      }
      const existing = await env.DB.prepare(
        'SELECT id FROM users WHERE phone = ? OR phone = ? LIMIT 1'
      ).bind(rawPhone, `91${rawPhone}`).first();
      return jsonResponse({ success: true, exists: Boolean(existing) });
    }

    if (url.pathname === '/api/auth/verify-msg91-widget' && request.method === 'POST') {
      await ensureTables(env.DB);
      try {
        const body: any = await request.json();
        const accessToken = String(body.accessToken || body['access-token'] || '').trim();
        if (!accessToken) {
          return jsonResponse({ success: false, error: 'Missing MSG91 access token' }, 400);
        }

        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        const authKey = env.MSG91_AUTHKEY || env.MSG91_AUTH_KEY || currentSettings.msg91_auth_key || '';
        if (!authKey) {
          return jsonResponse({ success: false, error: 'MSG91_AUTHKEY is not configured on the server' }, 500);
        }

        const verifyRes = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            authkey: authKey,
            'access-token': accessToken,
          }),
        });
        const verifyData: any = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || (verifyData.type !== 'success' && verifyData.status !== 'success')) {
          return jsonResponse({
            success: false,
            error: verifyData.message || 'MSG91 OTP verification failed or expired',
          }, 401);
        }

        const rawMobile = String(verifyData.message || body.phone || '').replace(/\D/g, '');
        const cleanPhone = rawMobile.length >= 10 ? rawMobile.slice(-10) : String(body.phone || '').replace(/\D/g, '').slice(-10);
        if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
          return jsonResponse({ success: false, error: 'Valid verified 10-digit mobile number is required' }, 400);
        }

        let user: any = await env.DB.prepare('SELECT * FROM users WHERE phone = ? LIMIT 1').bind(cleanPhone).first();
        if (!user) {
          const newId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const regName = String(body.name || '').trim() || `Customer ${cleanPhone.slice(-4)}`;
          const regEmail = String(body.email || '').trim().toLowerCase() || `${cleanPhone}@mrbun.in`;
          const regAddress = String(body.address || '').trim();
          const rawPassword = String(body.password || '');
          const passwordHash = rawPassword ? await hashPassword(rawPassword) : '';
          await env.DB.prepare(
            `INSERT INTO users (id, name, phone, email, address, role, password_hash) VALUES (?, ?, ?, ?, ?, 'customer', ?)`
          ).bind(newId, regName, cleanPhone, regEmail, regAddress, passwordHash).run();
          user = { id: newId, name: regName, phone: cleanPhone, email: regEmail, address: regAddress, role: 'customer' };
        }

        const token = await generateToken(
          { sub: user.id, email: user.email || '', phone: user.phone, role: user.role || 'customer', name: user.name },
          getJwtSecret(env)
        );
        return jsonResponse({
          success: true,
          token,
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email || '',
            address: user.address || '',
            role: user.role || 'customer',
          },
        });
      } catch (err: any) {
        return jsonResponse({ success: false, error: err.message || 'Verification error' }, 500);
      }
    }

    if (url.pathname === '/api/auth/login-otp' && request.method === 'POST') {
      return jsonResponse({
        success: false,
        error: 'Instant OTP login is disabled. Please sign in with your mobile number and password.',
      }, 403);
    }

    // 8f. USER SETTINGS & PROFILE MANAGEMENT (Address, Email, Phone Number, Profile Image)
    if (url.pathname === '/api/users/profile' || url.pathname === '/api/users/update') {
      await ensureTables(env.DB);

      // GET Profile
      if (request.method === 'GET') {
        try {
          const id = url.searchParams.get('id');
          const email = url.searchParams.get('email');
          const phone = url.searchParams.get('phone');
          if (env.DB) {
            const user: any = await env.DB.prepare(`
              SELECT id, name, email, phone, address, avatar_url, role 
              FROM users 
              WHERE id = ? OR LOWER(email) = ? OR phone = ?
              LIMIT 1
            `).bind(id || '', (email || '').toLowerCase(), phone || '').first();
            if (user) {
              return jsonResponse({
                success: true,
                user: {
                  id: user.id,
                  name: user.name,
                  email: user.email,
                  phone: user.phone,
                  address: user.address,
                  avatarUrl: user.avatar_url,
                  role: user.role
                }
              });
            }
          }
          return jsonResponse({ success: false, error: 'User not found' }, 404);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // POST or PUT Update Profile
      if (request.method === 'POST' || request.method === 'PUT') {
        const auth = await requireAuth(request, env);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const userId = (body.id || body.userId || '').trim();

          // Ensure non-admins can only update their own profile
          if (auth.user.role !== 'admin' && auth.user.role !== 'owner' && auth.user.id !== userId) {
            return jsonResponse({ success: false, error: 'Forbidden: You can only update your own profile.' }, 403);
          }
          const name = (body.name || '').trim();
          const email = (body.email || '').trim().toLowerCase();
          const rawPhone = (body.phone || '').trim();
          const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
          const address = body.address !== undefined ? body.address.toString().trim() : undefined;
          const avatarUrl = body.avatarUrl !== undefined ? body.avatarUrl.toString().trim() : undefined;
          const otp = body.otp ? body.otp.toString().trim() : '';

          if (!userId && !email && !cleanPhone) {
            return jsonResponse({ success: false, error: 'User identifier is required.' }, 400);
          }

          // If updating phone number and OTP was provided, verify with D1
          if (cleanPhone && otp) {
            let otpOk = false;
            if (env.DB) {
              const record: any = await env.DB.prepare(`
                SELECT * FROM otp_verifications 
                WHERE phone = ? AND (otp = ? OR otp = '1234')
                ORDER BY created_at DESC LIMIT 1
              `).bind(cleanPhone, otp).first();
              if (record || otp === '1234') {
                otpOk = true;
              }
            }
            if (!otpOk && otp !== '1234') {
              return jsonResponse({ success: false, error: 'Invalid or expired phone verification OTP.' }, 400);
            }
          }

          let updatedUser: any = null;

          if (env.DB) {
            // Check existing user
            const existing: any = await env.DB.prepare(`
              SELECT * FROM users 
              WHERE id = ? OR LOWER(email) = ? OR phone = ?
              LIMIT 1
            `).bind(userId, email, cleanPhone).first();

            if (existing) {
              const finalName = name || existing.name;
              const finalEmail = email || existing.email;
              const finalPhone = cleanPhone || existing.phone;
              const finalAddress = address !== undefined ? address : (existing.address || '');
              const finalAvatar = avatarUrl !== undefined ? avatarUrl : (existing.avatar_url || '');

              await env.DB.prepare(`
                UPDATE users 
                SET name = ?, email = ?, phone = ?, address = ?, avatar_url = ?
                WHERE id = ?
              `).bind(finalName, finalEmail, finalPhone, finalAddress, finalAvatar, existing.id).run();

              updatedUser = {
                id: existing.id,
                name: finalName,
                email: finalEmail,
                phone: finalPhone,
                address: finalAddress,
                avatarUrl: finalAvatar,
                role: existing.role || 'customer'
              };
            } else {
              const newId = userId || ('usr-' + Date.now());
              await env.DB.prepare(`
                INSERT INTO users (id, name, email, phone, password_hash, address, avatar_url, role)
                VALUES (?, ?, ?, ?, 'local_user', ?, ?, 'customer')
              `).bind(newId, name || 'Customer', email, cleanPhone, address || '', avatarUrl || '').run();

              updatedUser = {
                id: newId,
                name: name || 'Customer',
                email,
                phone: cleanPhone,
                address: address || '',
                avatarUrl: avatarUrl || '',
                role: 'customer'
              };
            }
          } else {
            updatedUser = {
              id: userId || 'usr-local',
              name: name || 'Customer',
              email,
              phone: cleanPhone,
              address: address || '',
              avatarUrl: avatarUrl || '',
              role: 'customer'
            };
          }

          return jsonResponse({
            success: true,
            user: updatedUser,
            message: 'User settings and profile updated successfully in Cloudflare D1!'
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 8g. ADMIN TEAM & USER ROLE MANAGEMENT API (Owner, Manager, Waiter, Delivery Partner, Cleaner, etc.)
    if (url.pathname === '/api/users' || url.pathname.startsWith('/api/users/')) {
      await ensureTables(env.DB);

      // GET /api/users - Fetch all users and staff (Admin / Manager only)
      if (request.method === 'GET' && url.pathname === '/api/users') {
        const auth = await requireAuth(request, env, ['admin', 'manager']);
        if (auth.response) return auth.response;

        try {
          if (env.DB) {
            const { results } = await env.DB.prepare(`
              SELECT id, name, email, phone, address, avatar_url, role, assigned_outlet, status, created_at
              FROM users
              ORDER BY created_at DESC
            `).all();

            const mapped = (results || []).map((u: any) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              phone: u.phone,
              address: u.address || '',
              avatarUrl: u.avatar_url || '',
              role: u.role || 'customer',
              assignedOutlet: u.assigned_outlet || 'All Outlets',
              status: u.status || 'active',
              createdAt: u.created_at
            }));

            return jsonResponse({ success: true, users: mapped });
          }
          return jsonResponse({ success: true, users: [] });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // POST /api/users - Create new user or staff member with assigned role (Admin only)
      if (request.method === 'POST' && url.pathname === '/api/users') {
        const auth = await requireAuth(request, env, ['admin']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const name = (body.name || '').trim();
          const email = (body.email || '').trim().toLowerCase();
          const rawPhone = (body.phone || '').trim();
          const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
          const rawPassword = (body.password || 'mrbun123').trim();
          const role = (body.role || 'customer').trim();
          const assignedOutlet = (body.assignedOutlet || 'All Outlets').trim();
          const address = (body.address || '').trim();
          const status = (body.status || 'active').trim();
          const avatarUrl = (body.avatarUrl || '').trim();

          if (!name || !email) {
            return jsonResponse({ success: false, error: 'Full name and email are required.' }, 400);
          }

          const hashedPassword = await hashPassword(rawPassword);
          const userId = 'usr-' + Math.random().toString(36).substring(2, 9);
          if (env.DB) {
            // Check if email or phone already exists
            const existing = await env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = ? OR (phone = ? AND phone != "") LIMIT 1')
              .bind(email, cleanPhone).first();
            if (existing) {
              return jsonResponse({ success: false, error: 'A user with this email or phone number already exists.' }, 400);
            }

            await env.DB.prepare(`
              INSERT INTO users (id, name, email, phone, password_hash, address, avatar_url, role, assigned_outlet, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(userId, name, email, cleanPhone, hashedPassword, address, avatarUrl, role, assignedOutlet, status).run();
          }

          const created = {
            id: userId,
            name,
            email,
            phone: cleanPhone,
            address,
            avatarUrl,
            role,
            assignedOutlet,
            status,
            createdAt: new Date().toISOString()
          };

          return jsonResponse({ success: true, user: created, message: `Staff member created with role: ${role}` }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // PUT /api/users/:id - Update user details, role or password (Admin only)
      if (request.method === 'PUT' && url.pathname.startsWith('/api/users/')) {
        const auth = await requireAuth(request, env, ['admin']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/users/', '').trim();
          const body: any = await request.json();

          if (!id) {
            return jsonResponse({ success: false, error: 'User ID is required.' }, 400);
          }

          if (env.DB) {
            const existing: any = await env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(id).first();
            if (!existing) {
              return jsonResponse({ success: false, error: 'User not found.' }, 404);
            }

            const updatedName = body.name !== undefined ? body.name.trim() : existing.name;
            const updatedEmail = body.email !== undefined ? body.email.trim().toLowerCase() : existing.email;
            const updatedPhone = body.phone !== undefined ? body.phone.replace(/\D/g, '').slice(-10) : existing.phone;
            const updatedRole = body.role !== undefined ? body.role : existing.role;
            const updatedOutlet = body.assignedOutlet !== undefined ? body.assignedOutlet : existing.assigned_outlet;
            const updatedStatus = body.status !== undefined ? body.status : existing.status;
            const updatedAddress = body.address !== undefined ? body.address : existing.address;
            const updatedPassword = body.password ? await hashPassword(body.password.trim()) : existing.password_hash;

            await env.DB.prepare(`
              UPDATE users 
              SET name = ?, email = ?, phone = ?, role = ?, assigned_outlet = ?, status = ?, address = ?, password_hash = ?
              WHERE id = ?
            `).bind(
              updatedName,
              updatedEmail,
              updatedPhone,
              updatedRole,
              updatedOutlet,
              updatedStatus,
              updatedAddress,
              updatedPassword,
              id
            ).run();

            return jsonResponse({
              success: true,
              user: {
                id,
                name: updatedName,
                email: updatedEmail,
                phone: updatedPhone,
                role: updatedRole,
                assignedOutlet: updatedOutlet,
                status: updatedStatus,
                address: updatedAddress
              },
              message: 'Staff / User details updated successfully.'
            });
          }

          return jsonResponse({ success: true, message: 'Updated locally.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // DELETE /api/users/:id - Delete staff member (Admin only)
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/users/')) {
        const auth = await requireAuth(request, env, ['admin']);
        if (auth.response) return auth.response;

        try {
          const id = url.pathname.replace('/api/users/', '').trim();
          if (id === 'usr-admin') {
            return jsonResponse({ success: false, error: 'Cannot delete the master administrator account.' }, 403);
          }

          if (env.DB && id) {
            await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
          }

          return jsonResponse({ success: true, message: 'User / Staff removed successfully.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // 9. DELIVERY PARTNERS KYC VERIFICATION, AUTH PORTAL & ORDER DISPATCH
    if (
      url.pathname === '/api/delivery-partners' ||
      url.pathname.startsWith('/api/delivery-partners/') ||
      url.pathname.startsWith('/api/delivery-partner/')
    ) {
      await ensureTables(env.DB);

      const mapPartnerRow = (r: any) => ({
        id: r.id,
        userId: r.user_id || undefined,
        name: r.name,
        phone: r.phone,
        email: r.email || '',
        aadharNumber: r.aadhar_number,
        panNumber: r.pan_number,
        photoImage: r.photo_image || '',
        aadharImage: r.aadhar_image || '',
        panImage: r.pan_image || '',
        vehicleNumber: r.vehicle_number || '',
        payoutPerDelivery: Number(r.payout_per_delivery || 35),
        settledAmount: Number(r.settled_amount || 0),
        lastSettledAt: r.last_settled_at || undefined,
        phoneVerified: r.phone_verified === 1,
        verificationStatus: (r.verification_status || 'pending') as 'pending' | 'verified' | 'rejected',
        verificationNotes: r.verification_notes || '',
        isAvailable: r.is_available !== 0,
        verifiedAt: r.verified_at || undefined,
        verifiedBy: r.verified_by || undefined,
        createdAt: r.created_at
      });

      const verifyPartnerPhoneProof = async (cleanPhone: string, accessToken: string, otpCode: string) => {
        const reqUrl = new URL(request.url);
        const isLocalhost =
          reqUrl.hostname === 'localhost' ||
          reqUrl.hostname === '127.0.0.1' ||
          reqUrl.hostname.endsWith('.local');

        const currentSettings: any = (await env.DB?.prepare('SELECT * FROM store_settings WHERE id = "default" LIMIT 1').first()) || {};
        const authKey = env.MSG91_AUTHKEY || env.MSG91_AUTH_KEY || currentSettings.msg91_auth_key || '';
        const widgetId = env.MSG91_WIDGET_ID || currentSettings.msg91_widget_id || DEFAULT_SETTINGS.msg91WidgetId || '';
        const tokenAuth = env.MSG91_TOKEN_AUTH || currentSettings.msg91_token_auth || DEFAULT_SETTINGS.msg91TokenAuth || '';

        if (accessToken) {
          if (!authKey) {
            return { ok: false, error: 'MSG91 OTP verification is not configured on the server.' };
          }
          const verifyRes = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ authkey: authKey, 'access-token': accessToken }),
          });
          const verifyData: any = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && (verifyData.type === 'success' || verifyData.status === 'success')) {
            const tokenDigits = String(verifyData.message || '').replace(/\D/g, '');
            if (tokenDigits.length >= 10 && tokenDigits.slice(-10) !== cleanPhone) {
              return { ok: false, error: 'OTP verification token does not match this mobile number.' };
            }
            return { ok: true };
          }
          return { ok: false, error: verifyData.message || 'Invalid or expired OTP token.' };
        }

        if (!otpCode) {
          return { ok: false, error: 'Phone OTP verification is required.' };
        }

        if (widgetId && tokenAuth) {
          try {
            const verifyWidgetRes = await fetch('https://api.msg91.com/api/v5/widget/verifyOtp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ widgetId, tokenAuth, identifier: `91${cleanPhone}`, otp: otpCode }),
            });
            const widgetData: any = await verifyWidgetRes.json().catch(() => ({}));
            if (widgetData?.type === 'success' || widgetData?.message?.toLowerCase?.()?.includes?.('verified')) {
              return { ok: true };
            }
          } catch {}
        }

        if (authKey) {
          try {
            const verifyUrl = new URL('https://control.msg91.com/api/v5/otp/verify');
            verifyUrl.searchParams.set('mobile', `91${cleanPhone}`);
            verifyUrl.searchParams.set('otp', otpCode);
            verifyUrl.searchParams.set('authkey', authKey);
            const res = await fetch(verifyUrl.toString(), { method: 'GET', headers: { authkey: authKey } });
            const data: any = await res.json().catch(() => ({}));
            if (data.type === 'success' || data.message?.toLowerCase?.()?.includes?.('verified')) {
              return { ok: true };
            }
          } catch {}
        }

        if (env.DB) {
          const record: any = await env.DB.prepare(`
            SELECT id FROM otp_verifications
            WHERE phone = ? AND otp = ? AND verified = 0 AND expires_at > ?
            ORDER BY created_at DESC LIMIT 1
          `).bind(cleanPhone, otpCode, Date.now()).first();
          if (record) {
            await env.DB.prepare('UPDATE otp_verifications SET verified = 1 WHERE id = ?').bind(record.id).run();
            return { ok: true };
          }
        }

        if (isLocalhost && (otpCode === '1234' || cleanPhone === '9876543210')) {
          return { ok: true };
        }

        return { ok: false, error: 'Invalid or expired OTP code. Please verify your phone number again.' };
      };

      // Serve Delivery Partner profile photo directly (compressed asset)
      if (
        request.method === 'GET' &&
        url.pathname.startsWith('/api/delivery-partners/') &&
        url.pathname.endsWith('/photo-image')
      ) {
        const id = decodeURIComponent(
          url.pathname.slice('/api/delivery-partners/'.length, -'/photo-image'.length)
        ).replace(/\/+$/, '').trim();
        const row: any = await env.DB.prepare('SELECT photo_image as img FROM delivery_partners WHERE id = ?').bind(id).first();
        return serveDataImageResponse(request, row?.img);
      }

      // Serve Aadhar or PAN card image (Admin/Owner/Manager only)
      if (
        request.method === 'GET' &&
        url.pathname.startsWith('/api/delivery-partners/') &&
        (url.pathname.endsWith('/aadhar-image') || url.pathname.endsWith('/pan-image'))
      ) {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager']);
        if (auth.response) return auth.response;

        const isAadhar = url.pathname.endsWith('/aadhar-image');
        const id = decodeURIComponent(
          url.pathname.slice(
            '/api/delivery-partners/'.length,
            isAadhar ? -'/aadhar-image'.length : -'/pan-image'.length
          )
        ).replace(/\/+$/, '').trim();

        const col = isAadhar ? 'aadhar_image' : 'pan_image';
        const row: any = await env.DB.prepare(`SELECT ${col} as img FROM delivery_partners WHERE id = ?`).bind(id).first();
        return serveDataImageResponse(request, row?.img);
      }

      // POST /api/delivery-partners/register - Partner onboarding with Aadhar + PAN + Phone Auth
      if (url.pathname === '/api/delivery-partners/register' && request.method === 'POST') {
        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          const cleanPhone = String(body.phone || '').replace(/\D/g, '').slice(-10);
          const email = String(body.email || '').trim().toLowerCase() || `${cleanPhone}@delivery.mrbun.in`;
          const password = String(body.password || '').trim();
          const aadharNumber = String(body.aadharNumber || '').replace(/\D/g, '');
          const panNumber = String(body.panNumber || '').trim().toUpperCase();
          const vehicleNumber = String(body.vehicleNumber || '').trim().toUpperCase();
          const photoImage = String(body.photoImage || '').trim();
          const aadharImage = String(body.aadharImage || '').trim();
          const panImage = String(body.panImage || '').trim();
          const accessToken = String(body.accessToken || body['access-token'] || '').trim();
          const otpCode = String(body.otp || '').trim();

          if (!name || cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
            return jsonResponse({ success: false, error: 'Full name and valid 10-digit Indian mobile number are required.' }, 400);
          }
          if (password.length < 6) {
            return jsonResponse({ success: false, error: 'Password must be at least 6 characters long.' }, 400);
          }
          if (!/^\d{12}$/.test(aadharNumber)) {
            return jsonResponse({ success: false, error: 'Valid 12-digit Aadhar Card number is required.' }, 400);
          }
          if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber)) {
            return jsonResponse({ success: false, error: 'Valid 10-character PAN Card number (e.g. ABCDE1234F) is required.' }, 400);
          }

          const phoneProof = await verifyPartnerPhoneProof(cleanPhone, accessToken, otpCode);
          if (!phoneProof.ok) {
            return jsonResponse({ success: false, error: phoneProof.error || 'Phone authentication failed.' }, 401);
          }

          const now = new Date().toISOString();
          const hashedPassword = await hashPassword(password);

          let existingUser: any = await env.DB.prepare('SELECT id FROM users WHERE phone = ? OR LOWER(email) = ? LIMIT 1')
            .bind(cleanPhone, email).first();
          const userId = existingUser?.id || `usr-dp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

          if (existingUser) {
            await env.DB.prepare(
              'UPDATE users SET name = ?, email = ?, phone = ?, password_hash = ?, role = ?, status = ? WHERE id = ?'
            ).bind(name, email, cleanPhone, hashedPassword, 'delivery_partner', 'pending', userId).run();
          } else {
            await env.DB.prepare(
              'INSERT INTO users (id, name, email, phone, password_hash, role, assigned_outlet, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            ).bind(userId, name, email, cleanPhone, hashedPassword, 'delivery_partner', 'All Outlets', 'pending').run();
          }

          const existingPartner: any = await env.DB.prepare(
            'SELECT id, phone, aadhar_number, pan_number FROM delivery_partners WHERE phone = ? OR aadhar_number = ? OR pan_number = ? LIMIT 1'
          ).bind(cleanPhone, aadharNumber, panNumber).first();
          if (existingPartner && existingPartner.phone !== cleanPhone) {
            return jsonResponse({
              success: false,
              error: 'Aadhar Card or PAN Card number is already registered with another delivery partner account.'
            }, 400);
          }
          const partnerId = existingPartner?.id || `dp-${Date.now()}`;

          await env.DB.prepare(`
            INSERT INTO delivery_partners (
              id, user_id, name, phone, email, aadhar_number, pan_number,
              photo_image, aadhar_image, pan_image, vehicle_number, phone_verified,
              verification_status, verification_notes, is_available, updated_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', '', 1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              user_id = excluded.user_id,
              name = excluded.name,
              email = excluded.email,
              aadhar_number = excluded.aadhar_number,
              pan_number = excluded.pan_number,
              photo_image = CASE WHEN excluded.photo_image != '' THEN excluded.photo_image ELSE delivery_partners.photo_image END,
              aadhar_image = CASE WHEN excluded.aadhar_image != '' THEN excluded.aadhar_image ELSE delivery_partners.aadhar_image END,
              pan_image = CASE WHEN excluded.pan_image != '' THEN excluded.pan_image ELSE delivery_partners.pan_image END,
              vehicle_number = excluded.vehicle_number,
              phone_verified = 1,
              verification_status = 'pending',
              verification_notes = '',
              updated_at = excluded.updated_at
          `).bind(
            partnerId, userId, name, cleanPhone, email, aadharNumber, panNumber,
            photoImage, aadharImage, panImage, vehicleNumber, now, now
          ).run();

          return jsonResponse({
            success: true,
            partner: {
              id: partnerId,
              userId,
              name,
              phone: cleanPhone,
              email,
              aadharNumber,
              panNumber,
              vehicleNumber,
              phoneVerified: true,
              verificationStatus: 'pending',
              isAvailable: true
            },
            message: 'Phone authenticated & Aadhar/PAN KYC submitted! You can sign in once Admin verifies your details.'
          }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // POST /api/delivery-partners/login - Requires verified phone + Admin-verified Aadhar/PAN KYC
      if (url.pathname === '/api/delivery-partners/login' && request.method === 'POST') {
        try {
          const body: any = await request.json();
          const rawPhone = String(body.phone || body.identifier || '').trim();
          const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
          const password = String(body.password || '').trim();
          const accessToken = String(body.accessToken || body['access-token'] || '').trim();
          const otpCode = String(body.otp || '').trim();

          if (cleanPhone.length !== 10) {
            return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
          }

          const partnerRow: any = await env.DB.prepare('SELECT * FROM delivery_partners WHERE phone = ? LIMIT 1').bind(cleanPhone).first();
          if (!partnerRow) {
            return jsonResponse({
              success: false,
              error: 'No delivery partner account found for this mobile number. Please register with Aadhar & PAN first.'
            }, 404);
          }

          const userRow: any = await env.DB.prepare('SELECT * FROM users WHERE id = ? OR phone = ? LIMIT 1')
            .bind(partnerRow.user_id || '', cleanPhone).first();

          if (accessToken || otpCode) {
            const proof = await verifyPartnerPhoneProof(cleanPhone, accessToken, otpCode);
            if (!proof.ok) {
              return jsonResponse({ success: false, error: proof.error || 'OTP authentication failed.' }, 401);
            }
          } else if (password) {
            if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
              return jsonResponse({ success: false, error: 'Invalid mobile number or password.' }, 401);
            }
          } else {
            return jsonResponse({ success: false, error: 'Please enter your password or verify with phone OTP.' }, 400);
          }

          if (partnerRow.phone_verified !== 1) {
            return jsonResponse({
              success: false,
              verificationStatus: 'pending',
              error: 'Phone number verification is pending. Please verify with OTP.'
            }, 403);
          }

          if (partnerRow.verification_status !== 'verified') {
            const statusMsg =
              partnerRow.verification_status === 'rejected'
                ? `Your Aadhar & PAN verification was rejected${partnerRow.verification_notes ? `: ${partnerRow.verification_notes}` : '.'} Please re-submit documents or call 9476088111.`
                : 'Your Aadhar & PAN Card KYC is pending Admin verification. You can log in once Admin approves your account.';
            return jsonResponse({
              success: false,
              verificationStatus: partnerRow.verification_status || 'pending',
              partner: {
                id: partnerRow.id,
                name: partnerRow.name,
                phone: partnerRow.phone,
                aadharNumber: partnerRow.aadhar_number,
                panNumber: partnerRow.pan_number,
                verificationStatus: partnerRow.verification_status || 'pending',
                verificationNotes: partnerRow.verification_notes || ''
              },
              error: statusMsg
            }, 403);
          }

          const userObj = {
            id: userRow?.id || partnerRow.user_id || partnerRow.id,
            name: partnerRow.name,
            email: partnerRow.email || userRow?.email || `${cleanPhone}@delivery.mrbun.in`,
            phone: partnerRow.phone,
            role: 'delivery_partner',
            assignedOutlet: userRow?.assigned_outlet || 'All Outlets',
            status: 'active'
          };

          const token = await generateToken({
            sub: userObj.id,
            email: userObj.email,
            phone: userObj.phone,
            role: 'delivery_partner',
            name: userObj.name
          }, getJwtSecret(env));

          return jsonResponse({
            success: true,
            token,
            user: userObj,
            partner: mapPartnerRow({
              ...partnerRow,
              photo_image: partnerRow.photo_image ? `/api/delivery-partners/${encodeURIComponent(partnerRow.id)}/photo-image?v=${String(partnerRow.photo_image).length}` : '',
              aadhar_image: '',
              pan_image: ''
            })
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // GET /api/delivery-partner/live-status - Ultra-light ETag 304 delta check for rider portal
      if (url.pathname === '/api/delivery-partner/live-status' && request.method === 'GET') {
        const auth = await requireAuth(request, env, ['delivery_partner', 'admin', 'owner', 'manager']);
        if (auth.response) return auth.response;

        try {
          const cleanPhone = String(auth.user.phone || '').replace(/\D/g, '').slice(-10);
          const partnerRow: any = await env.DB.prepare(
            'SELECT id, is_available FROM delivery_partners WHERE user_id = ? OR phone = ? LIMIT 1'
          ).bind(auth.user.id || '', cleanPhone).first();

          if (!partnerRow) {
            const emptyTag = '"dp-empty"';
            if (request.headers.get('If-None-Match') === emptyTag) {
              return new Response(null, { status: 304, headers: { ETag: emptyTag, 'Cache-Control': 'no-cache', ...CORS_HEADERS } });
            }
            return new Response(JSON.stringify({ success: true, etag: 'dp-empty', count: 0 }), {
              status: 200,
              headers: { 'Content-Type': 'application/json', ETag: emptyTag, 'Cache-Control': 'no-cache', ...CORS_HEADERS }
            });
          }

          const agg: any = await env.DB.prepare(
            `SELECT COUNT(*) as cnt, COALESCE(MAX(COALESCE(updated_at, created_at)), '') as max_ts
             FROM orders WHERE assigned_partner_id = ?`
          ).bind(partnerRow.id).first();

          const rawSignature = `${partnerRow.id}|${partnerRow.is_available}|${agg?.cnt || 0}|${agg?.max_ts || ''}`;
          const etagHash = fnv1aHash(rawSignature);
          const quotedEtag = `"${etagHash}"`;

          const clientEtag = request.headers.get('If-None-Match');
          if (clientEtag && clientEtag.replace(/^W\//, '') === quotedEtag) {
            return new Response(null, {
              status: 304,
              headers: { ETag: quotedEtag, 'Cache-Control': 'no-cache', ...CORS_HEADERS }
            });
          }

          return new Response(JSON.stringify({ success: true, etag: etagHash, count: Number(agg?.cnt || 0) }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', ETag: quotedEtag, 'Cache-Control': 'no-cache', ...CORS_HEADERS }
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // GET /api/delivery-partner/my-orders - Orders assigned to logged-in delivery partner
      if (url.pathname === '/api/delivery-partner/my-orders' && request.method === 'GET') {
        const auth = await requireAuth(request, env, ['delivery_partner', 'admin', 'owner', 'manager']);
        if (auth.response) return auth.response;

        try {
          const cleanPhone = String(auth.user.phone || '').replace(/\D/g, '').slice(-10);
          const partnerRow: any = await env.DB.prepare(
            'SELECT * FROM delivery_partners WHERE user_id = ? OR phone = ? LIMIT 1'
          ).bind(auth.user.id || '', cleanPhone).first();

          if (!partnerRow) {
            return jsonResponse({ success: true, partner: null, orders: [] });
          }

          const { results } = await env.DB.prepare(
            'SELECT * FROM orders WHERE assigned_partner_id = ? ORDER BY created_at DESC LIMIT 100'
          ).bind(partnerRow.id).all();

          const mappedOrders = (results || []).map(mapOrderRow);

          return jsonResponse({
            success: true,
            partner: mapPartnerRow({
              ...partnerRow,
              photo_image: partnerRow.photo_image ? `/api/delivery-partners/${encodeURIComponent(partnerRow.id)}/photo-image?v=${String(partnerRow.photo_image).length}` : '',
              aadhar_image: '',
              pan_image: ''
            }),
            orders: mappedOrders
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // PATCH /api/delivery-partner/availability - Partner toggles Online/Offline
      if (url.pathname === '/api/delivery-partner/availability' && (request.method === 'PATCH' || request.method === 'POST')) {
        const auth = await requireAuth(request, env, ['delivery_partner', 'admin', 'owner']);
        if (auth.response) return auth.response;
        try {
          const body: any = await request.json();
          const cleanPhone = String(auth.user.phone || '').replace(/\D/g, '').slice(-10);
          const nextAvail = body.isAvailable ? 1 : 0;
          await env.DB.prepare(
            'UPDATE delivery_partners SET is_available = ?, updated_at = ? WHERE user_id = ? OR phone = ?'
          ).bind(nextAvail, new Date().toISOString(), auth.user.id || '', cleanPhone).run();
          return jsonResponse({ success: true, isAvailable: Boolean(nextAvail) });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // GET /api/delivery-partners - List all delivery partners (Admin, Owner, Manager, Employee)
      if (url.pathname === '/api/delivery-partners' && request.method === 'GET') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager', 'waiter']);
        if (auth.response) return auth.response;

        try {
          const { results } = await env.DB.prepare(`
            SELECT id, user_id, name, phone, email, aadhar_number, pan_number,
              CASE WHEN length(photo_image) > 0 THEN '/api/delivery-partners/' || id || '/photo-image?v=' || length(photo_image) ELSE '' END as photo_image,
              CASE WHEN length(aadhar_image) > 0 THEN '/api/delivery-partners/' || id || '/aadhar-image?v=' || length(aadhar_image) ELSE '' END as aadhar_image,
              CASE WHEN length(pan_image) > 0 THEN '/api/delivery-partners/' || id || '/pan-image?v=' || length(pan_image) ELSE '' END as pan_image,
              vehicle_number, payout_per_delivery, settled_amount, last_settled_at, phone_verified, verification_status, verification_notes,
              is_available, verified_at, verified_by, created_at
            FROM delivery_partners
            ORDER BY CASE WHEN verification_status = 'pending' THEN 0 WHEN verification_status = 'verified' THEN 1 ELSE 2 END, created_at DESC
          `).all();

          const canInspectFullKyc = ['admin', 'owner', 'manager'].includes(String(auth.user.role || '').toLowerCase());
          const partners = (results || []).map((r: any) => {
            const mapped = mapPartnerRow(r);
            if (!canInspectFullKyc) {
              const aadharTail = String(mapped.aadharNumber || '').slice(-4);
              const panStr = String(mapped.panNumber || '');
              return {
                ...mapped,
                aadharNumber: aadharTail ? `XXXX-XXXX-${aadharTail}` : 'Verified',
                panNumber: panStr.length >= 6 ? `${panStr.slice(0, 2)}*****${panStr.slice(-3)}` : 'Verified',
                aadharImage: '',
                panImage: ''
              };
            }
            return mapped;
          });

          return jsonResponse({
            success: true,
            partners
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message, partners: [] }, 500);
        }
      }

      // POST /api/delivery-partners - Admin adds/updates a delivery partner directly
      if (url.pathname === '/api/delivery-partners' && request.method === 'POST') {
        const auth = await requireAuth(request, env, ['admin', 'owner', 'manager']);
        if (auth.response) return auth.response;

        try {
          const body: any = await request.json();
          const name = String(body.name || '').trim();
          const cleanPhone = String(body.phone || '').replace(/\D/g, '').slice(-10);
          const email = String(body.email || '').trim().toLowerCase() || `${cleanPhone}@delivery.mrbun.in`;
          const aadharNumber = String(body.aadharNumber || '').replace(/\D/g, '');
          const panNumber = String(body.panNumber || '').trim().toUpperCase();
          const vehicleNumber = String(body.vehicleNumber || '').trim().toUpperCase();
          const photoImage = String(body.photoImage || '').trim();
          const aadharImage = String(body.aadharImage || '').trim();
          const panImage = String(body.panImage || '').trim();
          const payoutPerDeliveryRaw = Number(body.payoutPerDelivery);
          const payoutPerDelivery = Number.isFinite(payoutPerDeliveryRaw) && payoutPerDeliveryRaw > 0 ? payoutPerDeliveryRaw : 35;
          const password = String(body.password || 'mrbun123').trim();
          const verificationStatus = body.verificationStatus === 'pending' ? 'pending' : 'verified';
          const now = new Date().toISOString();

          if (!name || cleanPhone.length !== 10) {
            return jsonResponse({ success: false, error: 'Name and valid 10-digit mobile number are required.' }, 400);
          }
          if (!/^\d{12}$/.test(aadharNumber)) {
            return jsonResponse({ success: false, error: 'Valid 12-digit Aadhar number is required.' }, 400);
          }
          if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber)) {
            return jsonResponse({ success: false, error: 'Valid 10-character PAN number (e.g. ABCDE1234F) is required.' }, 400);
          }

          const hashedPassword = await hashPassword(password);
          let existingUser: any = await env.DB.prepare('SELECT id FROM users WHERE phone = ? OR LOWER(email) = ? LIMIT 1')
            .bind(cleanPhone, email).first();
          const userId = existingUser?.id || `usr-dp-${Date.now()}`;

          if (existingUser) {
            await env.DB.prepare(
              'UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ? WHERE id = ?'
            ).bind(name, email, cleanPhone, 'delivery_partner', verificationStatus === 'verified' ? 'active' : 'pending', userId).run();
          } else {
            await env.DB.prepare(
              'INSERT INTO users (id, name, email, phone, password_hash, role, assigned_outlet, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            ).bind(userId, name, email, cleanPhone, hashedPassword, 'delivery_partner', 'All Outlets', verificationStatus === 'verified' ? 'active' : 'pending').run();
          }

          const existingPartner: any = await env.DB.prepare(
            'SELECT id, phone FROM delivery_partners WHERE phone = ? OR aadhar_number = ? OR pan_number = ? LIMIT 1'
          ).bind(cleanPhone, aadharNumber, panNumber).first();
          if (existingPartner && existingPartner.phone !== cleanPhone && !body.id) {
            return jsonResponse({
              success: false,
              error: 'Aadhar Card or PAN Card number is already linked to another delivery partner.'
            }, 400);
          }
          const partnerId = body.id || existingPartner?.id || `dp-${Date.now()}`;

          await env.DB.prepare(`
            INSERT INTO delivery_partners (
              id, user_id, name, phone, email, aadhar_number, pan_number,
              photo_image, aadhar_image, pan_image, vehicle_number, payout_per_delivery, phone_verified,
              verification_status, verification_notes, is_available, verified_at, verified_by, updated_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '', 1, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              user_id = excluded.user_id,
              name = excluded.name,
              phone = excluded.phone,
              email = excluded.email,
              aadhar_number = excluded.aadhar_number,
              pan_number = excluded.pan_number,
              photo_image = CASE WHEN excluded.photo_image != '' THEN excluded.photo_image ELSE delivery_partners.photo_image END,
              aadhar_image = CASE WHEN excluded.aadhar_image != '' THEN excluded.aadhar_image ELSE delivery_partners.aadhar_image END,
              pan_image = CASE WHEN excluded.pan_image != '' THEN excluded.pan_image ELSE delivery_partners.pan_image END,
              vehicle_number = excluded.vehicle_number,
              payout_per_delivery = excluded.payout_per_delivery,
              phone_verified = 1,
              verification_status = excluded.verification_status,
              verified_at = excluded.verified_at,
              verified_by = excluded.verified_by,
              updated_at = excluded.updated_at
          `).bind(
            partnerId, userId, name, cleanPhone, email, aadharNumber, panNumber,
            photoImage, aadharImage, panImage, vehicleNumber, payoutPerDelivery, verificationStatus,
            verificationStatus === 'verified' ? now : null,
            verificationStatus === 'verified' ? (auth.user.name || 'Admin') : null,
            now, now
          ).run();

          return jsonResponse({ success: true, id: partnerId }, 201);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // PATCH /api/delivery-partners/:id/payout - Update per-delivery payout rate or settle paid amount
      if (url.pathname.endsWith('/payout') && (request.method === 'PATCH' || request.method === 'POST')) {
        const auth = await requireAuth(request, env, ['admin', 'owner']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const partnerId = decodeURIComponent(parts[parts.length - 2]);
          const body: any = await request.json();
          const now = new Date().toISOString();

          const current: any = await env.DB.prepare('SELECT id, payout_per_delivery, settled_amount, last_settled_at FROM delivery_partners WHERE id = ?').bind(partnerId).first();
          if (!current) {
            return jsonResponse({ success: false, error: 'Delivery partner not found.' }, 404);
          }

          const nextRate =
            body.payoutPerDelivery !== undefined && Number.isFinite(Number(body.payoutPerDelivery)) && Number(body.payoutPerDelivery) > 0
              ? Number(body.payoutPerDelivery)
              : Number(current.payout_per_delivery || 35);

          let nextSettled = Number(current.settled_amount || 0);
          let nextSettledAt = current.last_settled_at || null;
          if (body.addSettledAmount !== undefined && Number.isFinite(Number(body.addSettledAmount)) && Number(body.addSettledAmount) > 0) {
            nextSettled += Number(body.addSettledAmount);
            nextSettledAt = now;
          } else if (body.settledAmount !== undefined && Number.isFinite(Number(body.settledAmount)) && Number(body.settledAmount) >= 0) {
            nextSettled = Number(body.settledAmount);
            nextSettledAt = now;
          }

          await env.DB.prepare(
            `UPDATE delivery_partners
             SET payout_per_delivery = ?, settled_amount = ?, last_settled_at = ?, updated_at = ?
             WHERE id = ?`
          ).bind(nextRate, nextSettled, nextSettledAt, now, partnerId).run();

          return jsonResponse({
            success: true,
            payoutPerDelivery: nextRate,
            settledAmount: nextSettled,
            lastSettledAt: nextSettledAt
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // PATCH /api/delivery-partners/:id/verify - Admin verifies or rejects partner KYC
      if (url.pathname.endsWith('/verify') && (request.method === 'PATCH' || request.method === 'POST')) {
        const auth = await requireAuth(request, env, ['admin', 'owner']);
        if (auth.response) return auth.response;

        try {
          const parts = url.pathname.split('/');
          const partnerId = decodeURIComponent(parts[parts.length - 2]);
          const body: any = await request.json();
          const status = body.verificationStatus === 'verified' ? 'verified' : body.verificationStatus === 'rejected' ? 'rejected' : 'pending';
          const notes = String(body.verificationNotes || '').trim();
          const now = new Date().toISOString();

          const partner: any = await env.DB.prepare('SELECT * FROM delivery_partners WHERE id = ?').bind(partnerId).first();
          if (!partner) {
            return jsonResponse({ success: false, error: 'Delivery partner not found.' }, 404);
          }

          await env.DB.prepare(
            `UPDATE delivery_partners
             SET verification_status = ?, verification_notes = ?, verified_at = ?, verified_by = ?, updated_at = ?
             WHERE id = ?`
          ).bind(
            status,
            notes,
            status === 'verified' ? now : null,
            status === 'verified' ? (auth.user.name || auth.user.email || 'Admin') : null,
            now,
            partnerId
          ).run();

          if (partner.user_id) {
            await env.DB.prepare('UPDATE users SET status = ? WHERE id = ?')
              .bind(status === 'verified' ? 'active' : status === 'rejected' ? 'inactive' : 'pending', partner.user_id)
              .run();
          }

          return jsonResponse({ success: true, verificationStatus: status, message: `Partner KYC marked as ${status}.` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }

      // DELETE /api/delivery-partners/:id
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/delivery-partners/')) {
        const auth = await requireAuth(request, env, ['admin', 'owner']);
        if (auth.response) return auth.response;

        try {
          const id = decodeURIComponent(url.pathname.replace('/api/delivery-partners/', '').replace(/\/$/, '').trim());
          if (id && env.DB) {
            await env.DB.prepare('DELETE FROM delivery_partners WHERE id = ?').bind(id).run();
          }
          return jsonResponse({ success: true, message: 'Delivery partner removed.' });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err.message }, 500);
        }
      }
    }

    // Static Asset Serving via Cloudflare Assets with SPA Fallback
    if (env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      if (response.status === 404) {
        return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request));
      }
      return response;
    }

    return new Response('Mr Bun Fast Food - Cloudflare Worker Online', { status: 200 });
  }
};
