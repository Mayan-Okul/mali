-- 0004: credit sales (Deni) and customer payments, applied oldest-first

-- 1. Sales: which are credit, and how much of each has been paid back
alter table sales
  add column on_credit boolean not null default false,
  add column amount_paid numeric(12,2) not null default 0,
  add constraint sales_amount_paid_valid check (amount_paid >= 0 and amount_paid <= qty * unit_price),
  add constraint sales_credit_needs_customer check (not on_credit or customer_id is not null);

-- 2. A balance can never go below zero
alter table customers
  add constraint customers_balance_nonnegative check (balance_owed >= 0);

-- 3. Payment history
create table payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  note text,
  paid_at timestamptz not null default now()
);

alter table payments enable row level security;

create policy "Users can only access their own shop's payments"
on payments for all
using (shop_id in (select id from shops where owner_id = auth.uid()));

create index idx_payments_customer on payments(customer_id, paid_at);

-- 4. record_sale now supports credit (the old 3-argument version is replaced)
drop function if exists public.record_sale(uuid, integer, uuid);

create function public.record_sale(
  p_product_id uuid,
  p_qty integer,
  p_customer_id uuid default null,
  p_on_credit boolean default false
)
returns table (sale_id uuid, remaining_stock integer, customer_balance numeric)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_product products%rowtype;
  v_customer customers%rowtype;
  v_sale_id uuid;
  v_total numeric(12,2);
begin
  if p_qty is null or p_qty < 1 then
    raise exception 'Quantity must be a whole number of at least 1';
  end if;
  if p_on_credit and p_customer_id is null then
    raise exception 'Pick a customer for a credit sale';
  end if;

  select * into v_product from products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  if p_customer_id is not null then
    select * into v_customer from customers
    where id = p_customer_id and shop_id = v_product.shop_id for update;
    if not found then
      raise exception 'Customer not found';
    end if;
  end if;

  if v_product.stock < p_qty then
    raise exception 'Not enough stock: only % left', v_product.stock;
  end if;

  v_total := p_qty * v_product.sell_price;

  update products set stock = stock - p_qty where id = v_product.id;

  insert into sales (shop_id, product_id, customer_id, qty, unit_price, unit_cost, on_credit)
  values (v_product.shop_id, v_product.id, p_customer_id, p_qty, v_product.sell_price, v_product.cost_price, p_on_credit)
  returning id into v_sale_id;

  if p_on_credit then
    update customers set balance_owed = balance_owed + v_total where id = v_customer.id;
    v_customer.balance_owed := v_customer.balance_owed + v_total;
  end if;

  return query select v_sale_id, v_product.stock - p_qty, v_customer.balance_owed;
end;
$$;

-- 5. record_payment: lowers the balance and pays off the oldest debts first
create function public.record_payment(
  p_customer_id uuid,
  p_amount numeric,
  p_note text default null
)
returns table (payment_id uuid, new_balance numeric)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_customer customers%rowtype;
  v_amount numeric(12,2);
  v_remaining numeric(12,2);
  v_outstanding numeric(12,2);
  v_take numeric(12,2);
  v_payment_id uuid;
  v_sale record;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment must be more than 0';
  end if;
  v_amount := round(p_amount, 2);

  select * into v_customer from customers where id = p_customer_id for update;
  if not found then
    raise exception 'Customer not found';
  end if;

  if v_amount > v_customer.balance_owed then
    raise exception 'Payment of KES % is more than the balance owed (KES %)',
      to_char(v_amount, 'FM999,999,990.00'), to_char(v_customer.balance_owed, 'FM999,999,990.00');
  end if;

  -- older balance (not backed by a credit sale) is paid first
  select coalesce(sum(qty * unit_price - amount_paid), 0) into v_outstanding
  from sales where customer_id = v_customer.id and on_credit;

  v_remaining := v_amount - least(v_amount, greatest(v_customer.balance_owed - v_outstanding, 0));

  for v_sale in
    select id, qty * unit_price - amount_paid as due
    from sales
    where customer_id = v_customer.id and on_credit and qty * unit_price - amount_paid > 0
    order by sold_at, id
    for update
  loop
    exit when v_remaining <= 0;
    v_take := least(v_remaining, v_sale.due);
    update sales set amount_paid = amount_paid + v_take where id = v_sale.id;
    v_remaining := v_remaining - v_take;
  end loop;

  insert into payments (shop_id, customer_id, amount, note)
  values (v_customer.shop_id, v_customer.id, v_amount, nullif(trim(p_note), ''))
  returning id into v_payment_id;

  update customers set balance_owed = balance_owed - v_amount where id = v_customer.id;

  return query select v_payment_id, v_customer.balance_owed - v_amount;
end;
$$;

revoke all on function public.record_sale(uuid, integer, uuid, boolean) from public, anon;
grant execute on function public.record_sale(uuid, integer, uuid, boolean) to authenticated;
revoke all on function public.record_payment(uuid, numeric, text) from public, anon;
grant execute on function public.record_payment(uuid, numeric, text) to authenticated;