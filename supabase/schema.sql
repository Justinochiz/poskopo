-- ============================================================================
-- JAYs POS - Supabase PostgreSQL Schema & Atomic Checkout RPC
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. Categories
create table if not exists public.categories (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);

-- Staff are created in Supabase Auth and assigned a role by an administrator.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'cashier')),
  created_at timestamptz not null default now()
);

-- 2. Products / Inventory
create table if not exists public.products (
  id text primary key,
  sku text,
  barcode text unique,
  name text not null,
  brand text default 'Generic',
  price numeric(12, 2) not null default 0,
  cost_price numeric(12, 2) not null default 0,
  description text default '',
  image text default '',
  image_asset_id text default '',
  category_id text references public.categories(id) on delete set null,
  count_in_stock integer not null default 0 check (count_in_stock >= 0),
  low_stock_threshold integer not null default 5,
  is_featured boolean not null default false,
  is_tingi boolean not null default false,
  bulk_price numeric(12, 2) not null default 0,
  unit_label text not null default 'pc',
  bulk_unit_label text default '',
  units_per_bulk integer not null default 1,
  price_tiers jsonb not null default '[]'::jsonb,
  bottle_deposit numeric(12, 2) not null default 0,
  expiration_date date,
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists is_tingi boolean not null default false;
alter table public.products add column if not exists bulk_price numeric(12, 2) not null default 0;
alter table public.products add column if not exists unit_label text not null default 'pc';
alter table public.products add column if not exists bulk_unit_label text default '';
alter table public.products add column if not exists units_per_bulk integer not null default 1;
alter table public.products add column if not exists price_tiers jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists bottle_deposit numeric(12, 2) not null default 0;
alter table public.products add column if not exists expiration_date date;
alter table public.products add column if not exists image_asset_id text default '';

create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_sku on public.products (sku);

-- 3. Completed POS Transactions / Receipts
create table if not exists public.transactions (
  id text primary key,
  receipt_number text not null unique,
  created_at timestamptz not null default now(),
  subtotal numeric(12, 2) not null default 0,
  discount_type text not null default 'fixed',
  discount_value numeric(12, 2) not null default 0,
  discount_amount numeric(12, 2) not null default 0,
  tax_rate numeric(6, 2) not null default 0,
  tax_inclusive boolean not null default false,
  tax_amount numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  payment_method text not null default 'Cash',
  amount_tendered numeric(12, 2) not null default 0,
  change_due numeric(12, 2) not null default 0,
  cashier_id uuid references auth.users(id) on delete set null,
  cashier text default 'Cashier 1',
  note text default '',
  status text not null default 'completed'
);

alter table public.transactions
  add column if not exists cashier_id uuid references auth.users(id) on delete set null;
alter table public.transactions
  add column if not exists utang_customer_id text;
alter table public.transactions
  add column if not exists bottle_deposit_total numeric(12, 2) not null default 0;

-- 4. Receipt Line Items
create table if not exists public.transaction_items (
  id bigserial primary key,
  transaction_id text not null references public.transactions(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  barcode text default '',
  sku text default '',
  name text not null,
  unit_price numeric(12, 2) not null default 0,
  unit_cost numeric(12, 2),
  quantity integer not null check (quantity > 0),
  stock_deducted integer not null default 1,
  sell_mode text not null default 'piece',
  line_discount numeric(12, 2) not null default 0,
  line_total numeric(12, 2) not null default 0
);

alter table public.transaction_items add column if not exists unit_cost numeric(12, 2);
alter table public.transaction_items add column if not exists stock_deducted integer not null default 1;
alter table public.transaction_items add column if not exists sell_mode text not null default 'piece';

create index if not exists idx_tx_items_tx_id on public.transaction_items (transaction_id);

-- This SECURITY DEFINER helper reads the caller's role without exposing profile writes.
create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = (select auth.uid())
$$;

revoke all on function public.current_staff_role() from public, anon;
grant execute on function public.current_staff_role() to authenticated;

-- Product photos use immutable public HTTPS URLs with private write access for admins.
insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
) values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read product photos" on storage.objects;
create policy "Public can read product photos" on storage.objects
  for select to public
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product photos" on storage.objects;
create policy "Admins can upload product photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and public.current_staff_role() = 'admin'
  );

drop policy if exists "Admins can update product photos" on storage.objects;
create policy "Admins can update product photos" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images'
    and public.current_staff_role() = 'admin'
  )
  with check (
    bucket_id = 'product-images'
    and public.current_staff_role() = 'admin'
  );

drop policy if exists "Admins can delete product photos" on storage.objects;
create policy "Admins can delete product photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'product-images'
    and public.current_staff_role() = 'admin'
  );

-- 5. Atomic Sale Checkout RPC (locks stock rows, deducts inventory, inserts receipt)
create or replace function public.complete_pos_sale(
  p_tx jsonb,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_product_id text;
  v_qty integer;
  v_stock_units integer;
  v_current_stock integer;
  v_product_name text;
  v_tx_id text;
  v_payment_method text;
  v_utang_customer_id text;
  v_total numeric(12, 2);
  v_credit_limit numeric(12, 2);
  v_current_balance numeric(12, 2);
begin
  if coalesce(public.current_staff_role(), '') not in ('admin', 'cashier') then
    raise exception 'An authorized staff account is required to complete a sale.';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Cannot complete checkout with an empty cart.';
  end if;

  -- Validate and lock each product row before deducting
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := v_item->>'productId';
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    v_stock_units := coalesce((v_item->>'stockDeducted')::integer, v_qty);

    if v_qty <= 0 or v_stock_units <= 0 then
      raise exception 'Invalid quantity for product %', v_product_id;
    end if;

    select count_in_stock, name
      into v_current_stock, v_product_name
      from public.products
      where id = v_product_id
      for update;

    if not found then
      raise exception 'Product "%" no longer exists in inventory.', coalesce(v_item->>'name', v_product_id);
    end if;

    if v_current_stock < v_stock_units then
      raise exception 'Insufficient stock for "%" (available: %, requested: %).', v_product_name, v_current_stock, v_stock_units;
    end if;

    update public.products
      set count_in_stock = count_in_stock - v_stock_units,
          updated_at = now()
      where id = v_product_id;
  end loop;

  v_tx_id := p_tx->>'id';
  v_payment_method := coalesce(p_tx->>'paymentMethod', 'Cash');
  v_utang_customer_id := nullif(coalesce(p_tx->>'utangCustomerId', ''), '');
  v_total := coalesce((p_tx->>'total')::numeric, 0);

  if v_payment_method = 'Utang' then
    if v_utang_customer_id is null then
      raise exception 'Select a suki profile before charging a sale to Utang.';
    end if;

    select balance, credit_limit
      into v_current_balance, v_credit_limit
      from public.utang_customers
      where id = v_utang_customer_id
      for update;

    if not found then
      raise exception 'The selected suki profile no longer exists.';
    end if;

    if v_current_balance + v_total > v_credit_limit then
      raise exception 'This sale exceeds the suki credit limit.';
    end if;
  end if;

  insert into public.transactions (
    id, receipt_number, created_at, subtotal, discount_type, discount_value,
    discount_amount, tax_rate, tax_inclusive, tax_amount, total,
    payment_method, amount_tendered, change_due, cashier_id, cashier, note, status,
    utang_customer_id, bottle_deposit_total
  ) values (
    v_tx_id,
    p_tx->>'receiptNumber',
    coalesce((p_tx->>'createdAt')::timestamptz, now()),
    coalesce((p_tx->>'subtotal')::numeric, 0),
    coalesce(p_tx->>'discountType', 'fixed'),
    coalesce((p_tx->>'discountValue')::numeric, 0),
    coalesce((p_tx->>'discountAmount')::numeric, 0),
    coalesce((p_tx->>'taxRate')::numeric, 0),
    coalesce((p_tx->>'taxInclusive')::boolean, false),
    coalesce((p_tx->>'taxAmount')::numeric, 0),
    v_total,
    v_payment_method,
    coalesce((p_tx->>'amountTendered')::numeric, 0),
    coalesce((p_tx->>'changeDue')::numeric, 0),
    auth.uid(),
    coalesce(p_tx->>'cashier', 'Cashier 1'),
    coalesce(p_tx->>'note', ''),
    coalesce(p_tx->>'status', 'completed'),
    v_utang_customer_id,
    coalesce((p_tx->>'bottleDepositTotal')::numeric, 0)
  );

  if v_payment_method = 'Utang' and v_utang_customer_id is not null then
    update public.utang_customers
      set balance = balance + v_total,
          updated_at = now()
      where id = v_utang_customer_id;

    insert into public.utang_entries (
      id, customer_id, entry_type, amount, transaction_id, note, actor, created_at
    ) values (
      'utg-' || v_tx_id,
      v_utang_customer_id,
      'charge',
      v_total,
      v_tx_id,
      coalesce(p_tx->>'receiptNumber', 'POS Utang'),
      coalesce(p_tx->>'cashier', 'Cashier 1'),
      coalesce((p_tx->>'createdAt')::timestamptz, now())
    );
  end if;

  insert into public.transaction_items (
    transaction_id, product_id, barcode, sku, name,
    unit_price, unit_cost, quantity, stock_deducted, sell_mode, line_discount, line_total
  )
  select
    v_tx_id,
    item->>'productId',
    coalesce(item->>'barcode', ''),
    coalesce(item->>'sku', ''),
    item->>'name',
    coalesce((item->>'unitPrice')::numeric, 0),
    nullif(item->>'unitCost', '')::numeric,
    (item->>'quantity')::integer,
    coalesce((item->>'stockDeducted')::integer, (item->>'quantity')::integer),
    coalesce(item->>'sellMode', 'piece'),
    coalesce((item->>'lineDiscount')::numeric, 0),
    coalesce((item->>'lineTotal')::numeric, 0)
  from jsonb_array_elements(p_items) as item;

  return p_tx;
end;
$$;

-- 6. Role-based Row Level Security
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

revoke all on public.profiles, public.categories, public.products,
  public.transactions, public.transaction_items from public, anon;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.categories, public.products,
  public.transactions, public.transaction_items to authenticated;

drop policy if exists "POS public access profiles" on public.profiles;
drop policy if exists "Staff can read own profile" on public.profiles;
create policy "Staff can read own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "POS public access categories" on public.categories;
drop policy if exists "Staff can read categories" on public.categories;
drop policy if exists "Admins can manage categories" on public.categories;
create policy "Staff can read categories" on public.categories
  for select to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'));
create policy "Admins can manage categories" on public.categories
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

drop policy if exists "POS public access products" on public.products;
drop policy if exists "Staff can read products" on public.products;
drop policy if exists "Admins can manage products" on public.products;
create policy "Staff can read products" on public.products
  for select to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'));
create policy "Admins can manage products" on public.products
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

drop policy if exists "POS public access transactions" on public.transactions;
drop policy if exists "Admins can manage transactions" on public.transactions;
drop policy if exists "Cashiers can read own transactions" on public.transactions;
create policy "Admins can manage transactions" on public.transactions
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');
create policy "Cashiers can read own transactions" on public.transactions
  for select to authenticated
  using (
    public.current_staff_role() = 'cashier'
    and cashier_id = (select auth.uid())
  );

drop policy if exists "POS public access transaction_items" on public.transaction_items;
drop policy if exists "Admins can manage transaction items" on public.transaction_items;
drop policy if exists "Cashiers can read own transaction items" on public.transaction_items;
create policy "Admins can manage transaction items" on public.transaction_items
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');
create policy "Cashiers can read own transaction items" on public.transaction_items
  for select to authenticated
  using (
    public.current_staff_role() = 'cashier'
    and exists (
      select 1
      from public.transactions as tx
      where tx.id = transaction_items.transaction_id
        and tx.cashier_id = (select auth.uid())
    )
  );

revoke all on function public.complete_pos_sale(jsonb, jsonb) from public, anon;
grant execute on function public.complete_pos_sale(jsonb, jsonb) to authenticated;

-- 7. Starter Seed Data (safe to re-run)
insert into public.categories (id, name) values
  ('5f15d5cdcb4a6642bddc0fe9e', 'Electronics'),
  ('5f15d545f3a046427a1c26e2', 'Beauty'),
  ('5f15d54cf3a046427a1c26e3', 'Computers'),
  ('5f15d5b2cb4a6642bddc0fe7', 'Home'),
  ('5f15d5b7cb4a6642bddc0fe8', 'Garden'),
  ('5f15d5cdcb4a6642bddc0fe9', 'Games')
on conflict (id) do nothing;

insert into public.products (
  id, sku, barcode, name, brand, price, cost_price, description, image, category_id, count_in_stock, low_stock_threshold, is_featured
) values
  ('5f15d8852a025143f9593a7c', 'SKU-1001', '4800001000010', 'FIFA 20', 'PS3', 250.00, 175.00, 'The most hard FIFA ever', 'https://www.freepngimg.com/thumb/fifa/11-2-fifa-png-images.png', '5f15d5cdcb4a6642bddc0fe9', 25, 5, true),
  ('5f15d92ee520d44421ed8e9b', 'SKU-1002', '4800001000020', 'Garden Chair', 'IKEA', 350.90, 245.63, 'beautiful chair for garden', '', '5f15d5b7cb4a6642bddc0fe8', 10, 5, true),
  ('5f15d964e520d44421ed8e9c', 'SKU-1003', '4800001000030', 'Swimming Pool', 'OBI', 1350.90, 945.63, 'beautiful Swimming Pool for garden', '', '5f15d5b7cb4a6642bddc0fe8', 10, 5, true),
  ('5f15d9b3e520d44421ed8e9d', 'SKU-1004', '4800001000040', 'Grass Cut Machine', 'OBI', 490.90, 343.63, 'Grass Cut Machine for garden', 'https://static1.squarespace.com/static/5a51022ff43b55247f47ccfc/5a567854f9619a96fd6233bb/5b74446c40ec9afbc633e555/1534346950637/Husqvarna+545FR+%282%29.png?format=1500w', '5f15d5b7cb4a6642bddc0fe8', 5, 5, true),
  ('5f15da13e520d44421ed8e9e', 'SKU-1005', '4800001000050', 'Sofa', 'Mobilix', 1000.00, 700.00, 'Big Sofa for living room', '', '5f15d5b2cb4a6642bddc0fe7', 2, 5, true)
on conflict (id) do nothing;

-- 8. Assign the initial admin account (create it in Supabase Auth first)
insert into public.profiles (id, role)
values ('5f31fa38-9008-486a-9c00-99b2428d8e74', 'admin')
on conflict (id) do update set role = excluded.role;

insert into public.profiles (id, role)
values ('1219a2e8-04ff-4e72-9cd3-10376b3648f4', 'cashier')
on conflict (id) do update set role = excluded.role;

-- 9. Suppliers & History Audit Logs
create table if not exists public.suppliers (
  id text primary key,
  name text not null,
  contact_person text default '',
  phone text default '',
  email text default '',
  address text default '',
  categories text default '',
  lead_time_days integer not null default 2,
  notes text default '',
  total_restocks integer not null default 0,
  total_spent numeric(12, 2) not null default 0,
  last_restocked_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.history_logs (
  id text primary key,
  action_type text not null,
  actor text default 'Admin',
  reference_id text default '',
  title text not null,
  details text default '',
  amount numeric(12, 2) not null default 0,
  units_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_history_logs_created_at on public.history_logs (created_at desc);

alter table public.suppliers enable row level security;
alter table public.history_logs enable row level security;

revoke all on public.suppliers, public.history_logs from public, anon;
grant select, insert, update, delete on public.suppliers, public.history_logs to authenticated;

drop policy if exists "Staff can read suppliers" on public.suppliers;
drop policy if exists "Admins can manage suppliers" on public.suppliers;
create policy "Staff can read suppliers" on public.suppliers
  for select to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'));
create policy "Admins can manage suppliers" on public.suppliers
  for all to authenticated
  using (public.current_staff_role() = 'admin')
  with check (public.current_staff_role() = 'admin');

drop policy if exists "Admins can read history logs" on public.history_logs;
drop policy if exists "Staff can insert history logs" on public.history_logs;
create policy "Admins can read history logs" on public.history_logs
  for select to authenticated
  using (public.current_staff_role() = 'admin');
create policy "Staff can insert history logs" on public.history_logs
  for insert to authenticated
  with check (public.current_staff_role() in ('admin', 'cashier'));

insert into public.suppliers (
  id, name, contact_person, phone, email, address, categories, lead_time_days, notes
) values
  ('sup-1001', 'Metro Manila Wholesale Supply', 'Marco Santos', '0917-555-0101', 'orders@mmwholesale.ph', 'Quezon City, Metro Manila', 'Games, Electronics, Computers', 2, 'Primary electronics & gaming distributor'),
  ('sup-1002', 'Prime Home & Garden Trading', 'Elena Reyes', '0918-555-0244', 'supply@primehomegarden.ph', 'Makati City, Metro Manila', 'Home, Garden', 3, 'Outdoor & furniture bulk supplier'),
  ('sup-1003', 'Pacific Retail & Beauty Corp.', 'Carlo Mendoza', '0919-555-0882', 'sales@pacificretail.ph', 'Pasig City, Metro Manila', 'Beauty, General Merchandise', 1, 'Same-week fast restock partner')
on conflict (id) do nothing;

-- 10. Sari-Sari Localized Tables: Utang Ledger, Bottle Deposits, and Kaha Reconciliation
create table if not exists public.utang_customers (
  id text primary key,
  name text not null,
  phone text default '',
  address text default '',
  credit_limit numeric(12, 2) not null default 1000,
  balance numeric(12, 2) not null default 0,
  notes text default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.utang_entries (
  id text primary key,
  customer_id text not null references public.utang_customers(id) on delete cascade,
  entry_type text not null check (entry_type in ('charge', 'hulog')),
  amount numeric(12, 2) not null check (amount > 0),
  transaction_id text,
  note text default '',
  actor text default 'Cashier 1',
  created_at timestamptz not null default now()
);

create table if not exists public.bottle_deposits (
  id text primary key,
  customer_name text default 'Walk-in Suki',
  product_id text references public.products(id) on delete set null,
  item_name text not null,
  qty_bottles integer not null default 0,
  qty_cases integer not null default 0,
  deposit_amount numeric(12, 2) not null default 0,
  status text not null default 'held' check (status in ('held', 'returned')),
  transaction_id text,
  notes text default '',
  created_at timestamptz not null default now(),
  returned_at timestamptz
);

create table if not exists public.cash_reconciliations (
  id text primary key,
  opening_cash numeric(12, 2) not null default 0,
  cash_sales numeric(12, 2) not null default 0,
  utang_collections numeric(12, 2) not null default 0,
  bottle_refunds numeric(12, 2) not null default 0,
  expected_cash numeric(12, 2) not null default 0,
  counted_cash numeric(12, 2) not null default 0,
  variance numeric(12, 2) not null default 0,
  denominations jsonb not null default '{}'::jsonb,
  notes text default '',
  cashier text default 'Admin',
  created_at timestamptz not null default now()
);

alter table public.utang_customers enable row level security;
alter table public.utang_entries enable row level security;
alter table public.bottle_deposits enable row level security;
alter table public.cash_reconciliations enable row level security;

revoke all on public.utang_customers, public.utang_entries,
  public.bottle_deposits, public.cash_reconciliations from public, anon;
grant select, insert, update, delete on public.utang_customers, public.utang_entries,
  public.bottle_deposits, public.cash_reconciliations to authenticated;

drop policy if exists "Staff can manage utang customers" on public.utang_customers;
create policy "Staff can manage utang customers" on public.utang_customers
  for all to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'))
  with check (public.current_staff_role() in ('admin', 'cashier'));

drop policy if exists "Staff can manage utang entries" on public.utang_entries;
create policy "Staff can manage utang entries" on public.utang_entries
  for all to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'))
  with check (public.current_staff_role() in ('admin', 'cashier'));

drop policy if exists "Staff can manage bottle deposits" on public.bottle_deposits;
create policy "Staff can manage bottle deposits" on public.bottle_deposits
  for all to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'))
  with check (public.current_staff_role() in ('admin', 'cashier'));

drop policy if exists "Staff can manage cash reconciliations" on public.cash_reconciliations;
create policy "Staff can manage cash reconciliations" on public.cash_reconciliations
  for all to authenticated
  using (public.current_staff_role() in ('admin', 'cashier'))
  with check (public.current_staff_role() in ('admin', 'cashier'));

-- Add each cashier account here after creating it in Supabase Auth:
-- insert into public.profiles (id, role)
-- values ('CASHIER-USER-ID', 'cashier')
-- on conflict (id) do update set role = excluded.role;
