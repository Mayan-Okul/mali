import { useState } from 'react';
import { MessageCircle, Pencil, Plus, Search, Users } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { deniReminder, formatKES, getDeniSummary, whatsappLink } from '../lib/dashboardStats';
import CustomerForm from '../components/customers/CustomerForm';

function ReminderButton({ customer, shopName }) {
  if (customer.balanceOwed <= 0) return null;
  const href = whatsappLink(customer.phone, deniReminder(customer.name, shopName, customer.balanceOwed));
  return (
    <a
      href={href || undefined}
      target="_blank"
      rel="noreferrer"
      aria-label={`Send ${customer.name} a WhatsApp reminder`}
      title={href ? undefined : 'Add a valid phone number to send reminders'}
      className={`min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold ${
        href ? 'bg-primary/10 text-primary hover:bg-primary/20' : 'bg-canvas text-muted opacity-60 pointer-events-none'
      }`}
    >
      <MessageCircle size={14} />
      Remind
    </a>
  );
}

function EditButton({ customer, onEdit }) {
  return (
    <button
      type="button"
      onClick={() => onEdit(customer)}
      aria-label={`Edit ${customer.name}`}
      className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-ink hover:bg-canvas"
    >
      <Pencil size={14} />
      Edit
    </button>
  );
}

function Balance({ amount }) {
  return amount > 0 ? (
    <span className="text-sm font-extrabold text-ink font-mono">{formatKES(amount)}</span>
  ) : (
    <span className="text-sm text-muted font-mono">Settled</span>
  );
}

export default function CustomersPage({ data, error, loading, shopId, shopName, onChanged }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [formCustomer, setFormCustomer] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  if (loading) {
    return (
      <div className="p-8 space-y-4 animate-pulse">
        <div className="h-8 bg-black/5 rounded-xl w-1/4" />
        <div className="h-64 bg-black/5 rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center text-red-600">
        <p>Failed to load customers: {error}</p>
      </div>
    );
  }

  const customers = data?.customers || [];
  const { total, count } = getDeniSummary(customers);
  const q = query.toLowerCase();
  const qDigits = query.replace(/\D/g, '');
  const rows = customers
    .filter(c => (filter === 'owing' ? c.balanceOwed > 0 : true))
    .filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        (qDigits !== '' && (c.phone || '').replace(/\D/g, '').includes(qDigits))
    )
    .sort((a, b) => b.balanceOwed - a.balanceOwed || a.name.localeCompare(b.name));

  function openForm(customer) {
    setSaveError('');
    setFormCustomer(customer);
  }

  function closeForm() {
    setFormCustomer(undefined);
    setSaveError('');
  }

  async function saveCustomer(values) {
    if (!shopId) {
      setSaveError('Your shop is still loading. Try again in a moment.');
      return;
    }
    setSaving(true);
    setSaveError('');
    const request = formCustomer
      ? supabase.from('customers').update(values).eq('id', formCustomer.id).select()
      : supabase.from('customers').insert({ shop_id: shopId, ...values }).select();
    const { data: saved, error: saveErr } = await request;
    setSaving(false);
    if (saveErr || !saved?.length) {
      console.error(saveErr || 'No row was saved');
      setSaveError('Could not save the customer. Check your connection and try again.');
      return;
    }
    setFormCustomer(undefined);
    onChanged?.();
  }

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink font-display tracking-tight">Customers & Deni</h1>
          <p className="text-sm text-muted">
            {count > 0
              ? `${formatKES(total)} owed by ${count} ${count === 1 ? 'customer' : 'customers'}`
              : 'Nobody owes you money right now.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm(null)}
          className="inline-flex items-center justify-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          <Plus size={18} />
          Add Customer
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-4 rounded-2xl border border-black/5 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            placeholder="Search by name or phone..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-canvas rounded-xl text-sm text-ink border-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {[
            ['all', 'All'],
            ['owing', 'Owes money'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === id ? 'bg-ink text-white' : 'bg-canvas text-muted hover:bg-black/5'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-black/5 shadow-sm p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-canvas rounded-full flex items-center justify-center mx-auto text-muted">
            <Users size={24} />
          </div>
          <p className="text-sm font-semibold text-ink">
            {customers.length === 0 ? 'No customers yet' : 'No customers found'}
          </p>
          <p className="text-xs text-muted">
            {customers.length === 0
              ? 'Click "Add Customer" to add your first one.'
              : 'Try a different search or filter.'}
          </p>
        </div>
      ) : (
        <>
          <ul className="lg:hidden space-y-3">
            {rows.map(c => (
              <li
                key={c.id}
                className={`bg-white rounded-2xl border border-black/5 shadow-sm px-4 py-3 ${
                  c.balanceOwed > 0 ? 'border-l-4 border-l-inventory' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink truncate">{c.name}</p>
                    <p className="text-xs text-muted truncate">{c.phone || 'No phone on record'}</p>
                  </div>
                  <Balance amount={c.balanceOwed} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <ReminderButton customer={c} shopName={shopName} />
                  <EditButton customer={c} onEdit={openForm} />
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden lg:block bg-white rounded-2xl border border-black/5 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/5 text-xs font-semibold text-muted bg-canvas/50">
                  <th className="py-3.5 px-6">Customer</th>
                  <th className="py-3.5 px-4">Phone</th>
                  <th className="py-3.5 px-4 text-right">Balance owed</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 text-sm">
                {rows.map(c => (
                  <tr key={c.id} className="hover:bg-canvas/40 transition-colors">
                    <td className="py-4 px-6 font-semibold text-ink">{c.name}</td>
                    <td className="py-4 px-4 text-muted">{c.phone || 'No phone on record'}</td>
                    <td className="py-4 px-4 text-right">
                      <Balance amount={c.balanceOwed} />
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center justify-end gap-2">
                        <ReminderButton customer={c} shopName={shopName} />
                        <EditButton customer={c} onEdit={openForm} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {formCustomer !== undefined && (
        <CustomerForm
          key={formCustomer?.id || 'new'}
          customer={formCustomer}
          saving={saving}
          serverError={saveError}
          onSubmit={saveCustomer}
          onClose={closeForm}
        />
      )}
    </div>
  );
}
