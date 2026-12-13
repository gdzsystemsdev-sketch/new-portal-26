import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORIES, type CategoryKey, type PlatformConfig } from '@/lib/statistics';

interface OptionalPlatformsModalProps {
  open: boolean;
  config: PlatformConfig;
  onClose: () => void;
  onSave: (category: CategoryKey, slot: 1 | 2, label: string) => Promise<void>;
}

export default function OptionalPlatformsModal({ open, config, onClose, onSave }: OptionalPlatformsModalProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const savedOnce = useRef(false);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    CATEGORIES.forEach(({ key }) => {
      config[key].forEach((slot) => {
        next[key + slot.slot] = slot.label.startsWith('Optional ') ? '' : slot.label;
      });
    });
    setDrafts(next);
  }, [open, config]);

  if (!open) return null;

  const fieldClass =
    'w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2.5 text-sm text-white placeholder:text-[#555555] outline-none transition-colors focus:border-[#FF1493]/60';

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const { key } of CATEGORIES) {
        for (const slot of [1, 2] as const) {
          await onSave(key, slot, drafts[key + slot] ?? '');
        }
      }
      savedOnce.current = true;
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit optional platforms"
        className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#0A0A0A] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Edit Optional Platforms</h3>
            <p className="mt-1 text-xs text-[#888888]">
              Set custom names for the optional platform slots. Leave a field blank to keep the default.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-[#888888] transition-colors hover:bg-white/5 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {CATEGORIES.map(({ key, title }) => (
            <div key={key} className="rounded-xl border border-white/10 bg-[#111111] p-4">
              <h4 className="text-sm font-medium text-white">{title}</h4>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {([1, 2] as const).map((slot) => (
                  <div key={slot}>
                    <label className="mb-1.5 block text-xs text-[#888888]">Optional {slot}</label>
                    <input
                      className={fieldClass}
                      placeholder={'Optional ' + slot}
                      value={drafts[key + slot] ?? ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [key + slot]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2.5 text-sm text-[#888888] transition-colors hover:bg-white/5 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-[#FF1493] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
