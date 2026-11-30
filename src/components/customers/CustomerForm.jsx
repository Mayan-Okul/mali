import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { isValidKePhone } from '../../lib/phone';

const inputCls =
  'w-full px-3.5 py-2.5 bg-canvas rounded-xl text-sm text-ink border-none focus:ring-2 focus:ring-primary';

function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-ink">{label}</span>
      <div className="mt-1">{children}</div>
      {error ? <p className="text-xs text-expenses mt-1">{error}</p> : hint && <p className="text-xs text-muted mt-1">{hint}</p>}
    </label>
  );
}

export default function CustomerForm({ customer, saving, serverError, onSubmit, onClose }) {
  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [errors, setErrors] = useState({});
  const nameRef = useRef(null);

  useEffect(() => {
    nameRef.current?.focus();
    const onKey = e => e.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  function handleSubmit(e) {
    e.preventDefault();
    const found = {};
    if (!name.trim()) found.name = 'Enter the customer name.';
    if (phone.trim() && !isValidKePhone(phone)) found.phone = 'Enter a Kenyan number like 0712 345 678 or +254 712 345 678.';
    setErrors(found);
    if (Object.keys(found).length) return;
    onSubmit({ name: name.trim(), phone: phone.trim() || null });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-ink/40" onClick={() => !saving && onClose()} />
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative bg-white w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-extrabold text-ink font-display tracking-tight">
            {customer ? 'Edit customer' : 'Add customer'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="w-10 h-10 -mt-2 -mr-2 flex items-center justify-center rounded-xl text-muted hover:bg-canvas"
          >
            <X size={20} />
          </button>
        </div>

        <Field label="Name" error={errors.name}>
          <input ref={nameRef} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Wanjiku Kamau" className={inputCls} />
        </Field>

        <Field label="Phone (optional)" error={errors.phone} hint="Used for WhatsApp reminders.">
          <input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0712 345 678" className={inputCls} />
        </Field>

        {!customer && <p className="text-xs text-muted">New customers start with a balance of KES 0.</p>}

        {serverError && <p className="text-sm text-expenses">{serverError}</p>}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-11 px-4 rounded-xl text-sm font-semibold text-muted hover:bg-canvas">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 px-5 rounded-xl text-sm font-semibold bg-primary text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : customer ? 'Save changes' : 'Add customer'}
          </button>
        </div>
      </form>
    </div>
  );
}
