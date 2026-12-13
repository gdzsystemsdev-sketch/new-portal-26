import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Loader as Loader2 } from 'lucide-react';
import { supabase, STAGE_PILL_CLASS, type Creator, type CreatorStage } from '@/lib/supabase';
import { insertCreator, loadCreators as loadCreatorsFromStore, updateCreator as updateCreatorRecord } from '@/lib/creatorStore';
import AddCreatorModal from '@/components/AddCreatorModal';
import CreatorDrawer, { type ProfileSelections } from '@/components/CreatorDrawer';

const EMPTY_SELECTIONS: ProfileSelections = { hardware: [], toys: [], wardrobe: [], environments: [] };

export default function Dashboard() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selections, setSelections] = useState<Record<string, ProfileSelections>>({});

  const loadCreators = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const { creators: roster } = await loadCreatorsFromStore();
    setCreators(roster);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadCreators();
  }, [loadCreators]);

  const addCreator = async (input: {
    display_name: string;
    handle: string;
    email: string;
    onboarding_progress: number;
    stage: CreatorStage;
  }) => {
    const saved = await insertCreator(input);
    if (!saved) throw new Error('Could not save the creator.');
    setCreators((prev) => [...prev, saved]);
  };

  const updateCreator = async (id: string, patch: { stage?: CreatorStage; onboarding_progress?: number }) => {
    setCreators((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    await updateCreatorRecord(id, patch);
  };

  const toggleOption = async (creatorId: string, group: keyof ProfileSelections, option: string) => {
    const current = selections[creatorId] ?? EMPTY_SELECTIONS;
    const list = current[group];
    const nextList = list.includes(option) ? list.filter((o) => o !== option) : [...list, option];
    const next = { ...current, [group]: nextList };
    setSelections((prev) => ({ ...prev, [creatorId]: next }));
    const { error } = await supabase
      .from('creator_profiles')
      .upsert({ creator_id: creatorId, [group]: nextList, updated_at: new Date().toISOString() });
    if (error) {
      setSelections((prev) => ({ ...prev, [creatorId]: current }));
    }
  };

  const selectedCreator = useMemo(() => creators.find((c) => c.id === selectedId) ?? null, [creators, selectedId]);

  useEffect(() => {
    if (!selectedCreator) return;
    const id = selectedCreator.id;
    if (selections[id]) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('creator_profiles').select('*').eq('creator_id', id).maybeSingle();
      if (cancelled || !data) return;
      setSelections((prev) => ({
        ...prev,
        [id]: {
          hardware: (data as { hardware: string[] }).hardware ?? [],
          toys: (data as { toys: string[] }).toys ?? [],
          wardrobe: (data as { wardrobe: string[] }).wardrobe ?? [],
          environments: (data as { environments: string[] }).environments ?? [],
        },
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedCreator, selections]);

  const activeCount = creators.filter((c) => c.stage === 'Active').length;
  const onboardingCount = creators.filter((c) => c.stage === 'Pre-Onboarding' || c.stage === 'Trial').length;

  return (
    <div>
      <div className="grid gap-6 sm:grid-cols-3">
        {[
          { label: 'ACTIVE MODELS', value: String(activeCount), subtitle: 'Active on roster' },
          { label: 'ONBOARDING PROGRESS', value: String(onboardingCount), subtitle: 'In setup pipeline' },
          { label: 'WEEKLY STREAMING HOURS', value: '0h', subtitle: 'Logged this week' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
            <p className="text-xs tracking-wide text-[#888888]">{kpi.label}</p>
            <p className="mt-3 text-4xl font-semibold text-white">{kpi.value}</p>
            <p className="mt-2 text-xs text-[#666666]">{kpi.subtitle}</p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-white">ALL MODELS</h2>
            <p className="mt-1 text-xs text-[#888888]">Manage every creator on the roster.</p>
          </div>
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-[#FF1493] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            <Plus size={16} />
            Add Creator
          </button>
        </div>

        {loading ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-white/10 bg-[#0A0A0A] text-[#888888]">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : loadError ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-white/10 bg-[#0A0A0A]">
            <p className="text-sm text-[#888888]">Could not load the roster. Please try again.</p>
          </div>
        ) : creators.length === 0 ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-white/10 bg-[#0A0A0A]">
            <p className="text-sm text-[#888888]">No creators added yet</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {creators.map((creator) => {
              const initial = creator.display_name.charAt(0).toUpperCase();
              const progress = creator.onboarding_progress;
              return (
                <button
                  key={creator.id}
                  onClick={() => setSelectedId(creator.id)}
                  className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 text-left transition-colors hover:border-white/25"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FF1493]/15 text-base font-semibold text-[#FF1493]">
                        {initial}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{creator.display_name}</p>
                        <p className="text-xs text-[#888888]">{creator.handle}</p>
                      </div>
                    </div>
                    <span
                      className={
                        'h-2 w-2 rounded-full ' +
                        (creator.stage === 'Active'
                          ? 'bg-emerald-400'
                          : creator.stage === 'Trial'
                            ? 'bg-amber-400'
                            : creator.stage === 'Paused'
                              ? 'bg-red-400'
                              : 'bg-[#888888]')
                      }
                    />
                  </div>

                  <p className="mt-4 truncate text-xs text-[#888888]">{creator.email}</p>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[#FF1493] transition-all" style={{ width: progress + '%' }} />
                    </div>
                    <span className="w-9 shrink-0 text-right text-xs text-[#888888]">{progress}%</span>
                  </div>

                  <div className="mt-4">
                    <span className={'inline-block rounded-full border px-3 py-1 text-xs ' + STAGE_PILL_CLASS[creator.stage]}>
                      {creator.stage}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <AddCreatorModal open={addOpen} onClose={() => setAddOpen(false)} onAdd={addCreator} />
      <CreatorDrawer
        creator={selectedCreator}
        selections={selectedCreator ? selections[selectedCreator.id] ?? null : null}
        onClose={() => setSelectedId(null)}
        onUpdate={updateCreator}
        onToggleOption={(group, option) => {
          if (selectedCreator) return toggleOption(selectedCreator.id, group, option);
          return Promise.resolve();
        }}
      />
    </div>
  );
}
