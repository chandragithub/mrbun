-- Mr Bun Fast Food Database Schema (Cloudflare D1 SQLite)
-- Database Name: mrbun (0b367436-034c-462f-8811-c1ac76ea2023)
-- Subdomain: mrbun.ceansystech.workers.dev
-- Helpline: 9476088111 | Email: contact@mrbun.in | FSSAI: 22926112000173

-- 1. Store Settings (Brand Identity, Logo, Phone, Email, Address, About Us, FSSAI, Payments)
CREATE TABLE IF NOT EXISTS store_settings (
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
    msg91_auth_key TEXT,
    msg91_template_id TEXT,
    msg91_widget_id TEXT,
    msg91_token_auth TEXT,
    payment_options_json TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Dynamic Menu Categories & Products Tables
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT DEFAULT '🍽️',
    tag TEXT,
    description TEXT,
    order_index INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 14. Mart Vendors (Bulk Grocery/Mart Orders & Vendor-Specific Discounts)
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
);

-- 15. Live User Sessions & Active Cart Tracking (For Admin Visibility)
CREATE TABLE IF NOT EXISTS user_sessions_cart (
    session_key TEXT PRIMARY KEY,
    user_id TEXT,
    user_name TEXT,
    user_phone TEXT,
    is_logged_in INTEGER DEFAULT 0,
    cart_items_json TEXT DEFAULT '[]',
    cart_total REAL DEFAULT 0,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 16. Stock Inventory & Vendor Raw Products (For Restocking & Procurement)
CREATE TABLE IF NOT EXISTS stock_inventory (
    id TEXT PRIMARY KEY,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT 'Raw Material',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'kg',
    min_threshold REAL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_raw_products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    vendor_name TEXT,
    product_name TEXT NOT NULL,
    unit TEXT DEFAULT 'kg',
    unit_price REAL DEFAULT 0,
    min_order_qty REAL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 17. Finance & Balance Sheet Ledger (Expenditures, Taxes Paid, Business Credits)
CREATE TABLE IF NOT EXISTS finance_entries (
    id TEXT PRIMARY KEY,
    entry_type TEXT NOT NULL, -- 'expenditure', 'tax', 'credit'
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL, -- 'burgers', 'pizzas', 'sandwiches', 'mocktails', 'sides', 'combos'
    description TEXT,
    price REAL NOT NULL,
    original_price REAL,
    is_veg INTEGER DEFAULT 1, -- 1 = veg, 0 = non-veg
    spicy_level INTEGER DEFAULT 1, -- 0 to 3
    rating REAL DEFAULT 4.8,
    reviews_count INTEGER DEFAULT 12,
    image TEXT NOT NULL,
    is_popular INTEGER DEFAULT 0,
    is_new INTEGER DEFAULT 1,
    tags TEXT,
    options_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Dynamic Offers & Discounts Table (Percentage OFF or Direct Cash Benefit)
CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL, -- 'percentage' or 'flat'
    discount_value REAL NOT NULL,
    min_order_amount REAL DEFAULT 0,
    max_discount REAL,
    offer_scope TEXT DEFAULT 'cafe', -- 'cafe' or 'mart'
    target_category TEXT DEFAULT 'all', -- 'all' or specific category id
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 14. Mart Vendors (Bulk Grocery/Mart Orders & Vendor-Specific Discounts)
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
);

-- 15. Live User Sessions & Active Cart Tracking (For Admin Visibility)
CREATE TABLE IF NOT EXISTS user_sessions_cart (
    session_key TEXT PRIMARY KEY,
    user_id TEXT,
    user_name TEXT,
    user_phone TEXT,
    is_logged_in INTEGER DEFAULT 0,
    cart_items_json TEXT DEFAULT '[]',
    cart_total REAL DEFAULT 0,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 16. Stock Inventory & Vendor Raw Products (For Restocking & Procurement)
CREATE TABLE IF NOT EXISTS stock_inventory (
    id TEXT PRIMARY KEY,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT 'Raw Material',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'kg',
    min_threshold REAL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_raw_products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    vendor_name TEXT,
    product_name TEXT NOT NULL,
    unit TEXT DEFAULT 'kg',
    unit_price REAL DEFAULT 0,
    min_order_qty REAL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 17. Finance & Balance Sheet Ledger (Expenditures, Taxes Paid, Business Credits)
CREATE TABLE IF NOT EXISTS finance_entries (
    id TEXT PRIMARY KEY,
    entry_type TEXT NOT NULL, -- 'expenditure', 'tax', 'credit'
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Multiple Outlets & Kitchens Table
CREATE TABLE IF NOT EXISTS outlets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    address TEXT NOT NULL,
    landmark TEXT,
    phone TEXT NOT NULL,
    timings TEXT NOT NULL,
    status TEXT NOT NULL, -- 'Open Now', 'Late Night Available', 'Coming Soon', 'Renovating'
    image TEXT NOT NULL,
    features_json TEXT,
    seating_capacity TEXT,
    is_flagship INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Customer Orders & Approvals Table
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_type TEXT DEFAULT 'delivery', -- 'delivery' or 'pickup'
    delivery_address TEXT NOT NULL,
    items_json TEXT NOT NULL,
    subtotal REAL NOT NULL,
    discount REAL DEFAULT 0,
    tax REAL NOT NULL,
    delivery_fee REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    payment_method TEXT DEFAULT 'upi', -- 'cod', 'upi', 'card'
    payment_status TEXT DEFAULT 'pending', -- 'pending', 'paid'
    order_status TEXT DEFAULT 'pending', -- 'pending', 'confirmed', 'preparing', 'baking', 'out_for_delivery', 'delivered', 'cancelled'
    order_notes TEXT,
    fssai_license TEXT DEFAULT '22926112000173',
    admin_notification_json TEXT,
    customer_confirmation_json TEXT,
    approved_at TEXT,
    approved_by TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Party & Catering Bookings Table
CREATE TABLE IF NOT EXISTS party_orders (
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
    payment_method TEXT DEFAULT 'online', -- 'online', 'upi', 'cash_before_prep'
    payment_status TEXT DEFAULT 'pending',
    special_notes TEXT,
    status TEXT DEFAULT 'pending', -- 'pending', 'confirmed', 'catering_scheduled', 'completed', 'cancelled'
    admin_notification_json TEXT,
    customer_confirmation_json TEXT,
    approved_at TEXT,
    approved_by TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6b. Curated Celebration Packages Table (Dynamic Admin Package Customization)
CREATE TABLE IF NOT EXISTS party_packages (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    tagline TEXT NOT NULL,
    min_guests INTEGER DEFAULT 10,
    price REAL NOT NULL,
    price_type TEXT DEFAULT 'per_plate', -- 'per_plate' or 'fixed'
    badge TEXT,
    image TEXT NOT NULL,
    includes_json TEXT NOT NULL,
    recommended_for TEXT,
    popular_items_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. Registered Users, Staff & Admins
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password_hash TEXT NOT NULL,
    address TEXT,
    avatar_url TEXT,
    role TEXT DEFAULT 'customer', -- 'owner', 'manager', 'waiter', 'delivery_partner', 'cleaner', 'admin', 'customer'
    assigned_outlet TEXT,
    status TEXT DEFAULT 'active', -- 'active', 'inactive', 'on_leave'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed Master Administrator Account
INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, role, address, assigned_outlet, status) 
VALUES ('usr-admin', 'Mr Bun Master Admin', 'admin@mrbun.in', '9476088111', 'admin123', 'admin', 'Central Kitchen & HQ', 'All Outlets', 'active');

-- 8. Franchise Expressions of Interest
CREATE TABLE IF NOT EXISTS franchise_applications (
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
);

-- 8b. Franchise Models / Formats Table (Dynamic Admin Customization)
CREATE TABLE IF NOT EXISTS franchise_models (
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
);

-- 14. Mart Vendors (Bulk Grocery/Mart Orders & Vendor-Specific Discounts)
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
);

-- 15. Live User Sessions & Active Cart Tracking (For Admin Visibility)
CREATE TABLE IF NOT EXISTS user_sessions_cart (
    session_key TEXT PRIMARY KEY,
    user_id TEXT,
    user_name TEXT,
    user_phone TEXT,
    is_logged_in INTEGER DEFAULT 0,
    cart_items_json TEXT DEFAULT '[]',
    cart_total REAL DEFAULT 0,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 16. Stock Inventory & Vendor Raw Products (For Restocking & Procurement)
CREATE TABLE IF NOT EXISTS stock_inventory (
    id TEXT PRIMARY KEY,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT 'Raw Material',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'kg',
    min_threshold REAL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_raw_products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    vendor_name TEXT,
    product_name TEXT NOT NULL,
    unit TEXT DEFAULT 'kg',
    unit_price REAL DEFAULT 0,
    min_order_qty REAL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 17. Finance & Balance Sheet Ledger (Expenditures, Taxes Paid, Business Credits)
CREATE TABLE IF NOT EXISTS finance_entries (
    id TEXT PRIMARY KEY,
    entry_type TEXT NOT NULL, -- 'expenditure', 'tax', 'credit'
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 9. Customer Food & Service Reviews
CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    rating REAL NOT NULL,
    comment TEXT NOT NULL,
    menu_item TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 10. MSG91 OTP Verifications Table
CREATE TABLE IF NOT EXISTS otp_verifications (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL,
    otp TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    verified INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 11. Customer Contact & Direct Feedback Messages Table
CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    sent_to_email TEXT DEFAULT 'contact@mrbun.in',
    status TEXT DEFAULT 'new',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 12. Grocery, Bakery, Cool Drinks & Frozen Mart Tables (Separate from Main Food Menu)
CREATE TABLE IF NOT EXISTS grocery_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT DEFAULT '🛒',
    description TEXT,
    order_index INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 14. Mart Vendors (Bulk Grocery/Mart Orders & Vendor-Specific Discounts)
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
);

-- 15. Live User Sessions & Active Cart Tracking (For Admin Visibility)
CREATE TABLE IF NOT EXISTS user_sessions_cart (
    session_key TEXT PRIMARY KEY,
    user_id TEXT,
    user_name TEXT,
    user_phone TEXT,
    is_logged_in INTEGER DEFAULT 0,
    cart_items_json TEXT DEFAULT '[]',
    cart_total REAL DEFAULT 0,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 16. Stock Inventory & Vendor Raw Products (For Restocking & Procurement)
CREATE TABLE IF NOT EXISTS stock_inventory (
    id TEXT PRIMARY KEY,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT 'Raw Material',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'kg',
    min_threshold REAL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_raw_products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    vendor_name TEXT,
    product_name TEXT NOT NULL,
    unit TEXT DEFAULT 'kg',
    unit_price REAL DEFAULT 0,
    min_order_qty REAL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 17. Finance & Balance Sheet Ledger (Expenditures, Taxes Paid, Business Credits)
CREATE TABLE IF NOT EXISTS finance_entries (
    id TEXT PRIMARY KEY,
    entry_type TEXT NOT NULL, -- 'expenditure', 'tax', 'credit'
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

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
);

-- 13. Delivery Zones (Pin Code, KM Range, Per-Pin Delivery Fee & Free Delivery Threshold)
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
);

-- 14. Mart Vendors (Bulk Grocery/Mart Orders & Vendor-Specific Discounts)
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
);

-- 15. Live User Sessions & Active Cart Tracking (For Admin Visibility)
CREATE TABLE IF NOT EXISTS user_sessions_cart (
    session_key TEXT PRIMARY KEY,
    user_id TEXT,
    user_name TEXT,
    user_phone TEXT,
    is_logged_in INTEGER DEFAULT 0,
    cart_items_json TEXT DEFAULT '[]',
    cart_total REAL DEFAULT 0,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 16. Stock Inventory & Vendor Raw Products (For Restocking & Procurement)
CREATE TABLE IF NOT EXISTS stock_inventory (
    id TEXT PRIMARY KEY,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT 'Raw Material',
    quantity REAL DEFAULT 0,
    unit TEXT DEFAULT 'kg',
    min_threshold REAL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_raw_products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    vendor_name TEXT,
    product_name TEXT NOT NULL,
    unit TEXT DEFAULT 'kg',
    unit_price REAL DEFAULT 0,
    min_order_qty REAL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 17. Finance & Balance Sheet Ledger (Expenditures, Taxes Paid, Business Credits)
CREATE TABLE IF NOT EXISTS finance_entries (
    id TEXT PRIMARY KEY,
    entry_type TEXT NOT NULL, -- 'expenditure', 'tax', 'credit'
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
