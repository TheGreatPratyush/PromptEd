import React, { useEffect, useState } from 'react';
import { Settings, X } from 'lucide-react';

export default function SettingsModal({
  isOpen,
  settings,
  strategies = [],
  onClose,
  onSave,
}) {
  const [form, setForm] = useState(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 p-4 backdrop-blur-[1px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-neutral-700" />
            <h2 className="text-sm font-semibold text-neutral-900">
              Learning Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700">
              Default Learning Strategy
            </label>
            <select
              value={form.defaultStrategy}
              onChange={(e) =>
                setForm({ ...form, defaultStrategy: e.target.value })
              }
              className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-400 focus:outline-none"
            >
              <option value="auto">Auto-detect</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {[
            {
              key: 'learningModeDefault',
              label: 'Enable Learning Mode by default',
            },
            {
              key: 'autoDetect',
              label: 'Automatic strategy detection',
            },
            {
              key: 'preserveContext',
              label: 'Preserve conversation context across turns',
            },
            {
              key: 'extensionEnabled',
              label: 'Enable browser extension integration',
            },
          ].map(({ key, label }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-neutral-200 px-3.5 py-2.5"
            >
              <span className="text-xs font-medium text-neutral-800">
                {label}
              </span>
              <input
                type="checkbox"
                checked={Boolean(form[key])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="h-4 w-4 accent-neutral-900"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-neutral-200 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800"
          >
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
