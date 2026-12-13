import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Copy, Check, Users, Video, MessageCircle, Heart, ChartLine as LineChart, Wallet, KeyRound, BookOpen, UserPlus, FolderOpen, X, Download, Search, FileText, Music, Image as ImageIcon, Play, FolderDown, SquareTerminal as TerminalSquare } from 'lucide-react';
import { safeTrim } from '@/lib/strings';
import { subscribe } from '@/lib/snapshotStore';
import {
  buildOverview,
  loadRoster,
  totalsFor,
  uploadedItemCount,
  folderLabelOff,
  folderLabelSub,
  bookmarkTitles,
  buildVault,
  downloadVaultItem,
  downloadFolderMetadata,
  formatCurrency,
  FOLDER_TITLE,
  type ModelOverview,
  type OverviewCreator,
  type VaultItem,
  type VaultPlatform,
  type VaultCategory,
  type VaultKind,
  type DownloadResult,
  loadAdminRevenueEntries,
  competitionTitle,
  collectRawModelRecord,
  pruneForDisplay,
} from '@/lib/modelOverview';

const ACCENT = '#FF1493';

/* ---------- Small shared pieces ---------- */

function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'accent' }) {
  const tones: Record<string, string> = {
    neutral: 'border-white/15 bg-white/5 text-[#888888]',
    good: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    warn: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
    bad: 'border-red-400/30 bg-red-400/10 text-red-300',
    accent: 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]',
  };
  return <span className={'inline-block rounded-full border px-2.5 py-0.5 text-xs ' + tones[tone]}>{text}</span>;
}

function Card(props: {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number | string; className?: string; style?: React.CSSProperties }>;
  children: React.ReactNode;
}) {
  const Icon = props.icon;
  return (
    <section id={props.id} className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
      <div className="mb-5 flex items-center gap-3">
        <Icon size={18} style={{ color: ACCENT }} />
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">{props.title}</h2>
          <p className="mt-0.5 text-xs text-[#888888]">{props.subtitle}</p>
        </div>
      </div>
      {props.children}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/5 bg-black/40 p-4">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: ACCENT }}>
        {title}
      </p>
      {children}
    </div>
  );
}

function FieldRow({ label, value }: { label: string; value: string | number | boolean }) {
  const display =
    typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value).trim() === '' ? 'Not submitted yet' : String(value);
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/5 py-2 last:border-0">
      <span className="shrink-0 text-xs text-[#888888]">{label}</span>
      <span className={'text-right text-sm ' + (display === 'Not submitted yet' ? 'text-[#666666]' : 'font-medium text-white')}>
        {display}
      </span>
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <p className="rounded-lg border border-white/5 bg-black/40 px-4 py-3 text-sm text-[#666666]">{text}</p>;
}

function SecretValue({ value }: { value: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!value || value === '—') return <span className="text-sm text-[#666666]">Not submitted yet</span>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono text-sm text-white">{shown ? value : '••••••••'}</span>
      <button onClick={() => setShown((prev) => !prev)} className="rounded p-1 text-[#888888] transition-colors hover:text-white" aria-label={shown ? 'Hide password' : 'Show password'}>
        {shown ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
      <button onClick={copy} className="rounded p-1 text-[#888888] transition-colors hover:text-white" aria-label="Copy password">
        {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
      </button>
    </span>
  );
}

const STATUS_TONE: Record<string, 'neutral' | 'good' | 'warn' | 'bad'> = {
  Active: 'good',
  'Pending Setup': 'warn',
  'Needs Verification': 'bad',
  Verified: 'good',
  Pending: 'warn',
  'Not Started': 'neutral',
  Upcoming: 'warn',
  Completed: 'good',
  Cancelled: 'bad',
};

/* ---------- Page ---------- */

export default function ModelOverview() {
  const navigate = useNavigate();
  const params = useParams();
  const routeId = safeTrim(params.creatorId);
  const [roster, setRoster] = useState<OverviewCreator[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [overview, setOverview] = useState<ModelOverview | null>(null);

  useEffect(() => {
    setRoster(loadRoster());
  }, []);

  useEffect(() => {
    if (!selectedId && routeId) setSelectedId(routeId);
  }, [routeId, selectedId]);

  // Live sync: rebuild the overview whenever any snapshot key changes, and
  // whenever another tab writes to localStorage.
  useEffect(() => {
    if (!selectedId) {
      setOverview(null);
      return;
    }
    let frame = 0;
    const rebuild = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setOverview(buildOverview(selectedId)));
    };
    rebuild();
    const unsubscribe = subscribe(rebuild);
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('minicookies_')) rebuild();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.cancelAnimationFrame(frame);
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, [selectedId]);

  const creator = roster.find((entry) => entry.id === selectedId) ?? null;

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div>
      <button
        onClick={() => navigate('/dashboard')}
        className="mb-6 inline-flex items-center gap-2 text-sm text-[#888888] transition-colors hover:text-white"
      >
        <ArrowLeft size={15} /> Back to Dashboard
      </button>

      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Model Overview <span style={{ color: ACCENT }}>.</span>
          </h1>
          <p className="mt-2 text-sm text-[#888888]">
            A live, read-only snapshot of everything a model has submitted across their portal.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <select
            value={selectedId}
            onChange={(e) => {
              const id = safeTrim(e.target.value);
              setSelectedId(id);
              navigate(id ? '/model-overview/' + id : '/model-overview', { replace: true });
            }}
            className={
              'w-full appearance-none rounded-lg border border-white/10 bg-black/50 px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#FF1493]/60 ' +
              (selectedId ? 'text-white' : 'text-[#888888]')
            }
          >
            <option value="" className="bg-[#111111]">Select a model…</option>
            {roster.map((entry) => (
              <option key={entry.id} value={entry.id} className="bg-[#111111]">
                {entry.name || entry.handle || entry.id}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#888888]" />
        </div>
      </div>

      {!selectedId ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#0A0A0A]">
          <Users size={28} className="text-[#444444]" />
          <p className="text-sm text-[#888888]">Pick a model above to see their full submitted profile.</p>
        </div>
      ) : !creator ? (
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-white/10 bg-[#0A0A0A]">
          <p className="text-sm text-[#888888]">This model is no longer on the roster.</p>
        </div>
      ) : !overview ? null : (
        <OverviewBody creator={creator} overview={overview} onJump={jump} />
      )}
    </div>
  );
}

function OverviewBody({
  creator,
  overview,
  onJump,
}: {
  creator: OverviewCreator;
  overview: ModelOverview;
  onJump: (id: string) => void;
}) {
  const { gross, net } = totalsFor(overview);
  const activeMetrics = overview.metrics.filter((metric) => metric.status === 'Active');
  const streamingPlatforms = overview.metrics.filter((metric) => metric.category === 'Streaming');
  const offPlatforms = overview.metrics.filter((metric) => metric.category === 'Off-Platform');
  const subPlatforms = overview.metrics.filter((metric) => metric.category === 'Subscriptions');
  const revenueEntries = loadAdminRevenueEntries(creator.id);

  const kpis = [
    { label: 'GROSS EARNINGS', value: formatCurrency(gross) },
    { label: 'NET EARNINGS', value: formatCurrency(net) },
    { label: 'HOURS STREAMED', value: overview.activity.streamingHours + 'h' },
    { label: 'BOOKED SHIFTS', value: String(overview.bookings.length) },
    { label: 'UPLOADED ITEMS', value: String(uploadedItemCount(overview)) },
    { label: 'PAYOUT STATUS', value: overview.adminPayoutStatus },
  ];

  return (
    <div className="space-y-6">
      {/* ---------- 1. Top bar: identity, badges, KPIs ---------- */}
      <section className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-semibold"
            style={{ backgroundColor: ACCENT + '26', color: ACCENT }}
          >
            {(creator.name || '?').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold text-white">{creator.name || 'Unnamed model'}</p>
            <p className="truncate text-xs text-[#888888]">
              {creator.handle || 'no handle'} · {creator.email || 'no email'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill text={creator.stage} tone={creator.stage === 'Active' ? 'good' : creator.stage === 'Paused' ? 'bad' : 'warn'} />
            <Pill text={'Onboarding ' + creator.progress + '%'} tone="accent" />
          </div>
        </div>
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full transition-all" style={{ width: creator.progress + '%', backgroundColor: ACCENT }} />
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-white/5 bg-black/40 p-4">
              <p className="text-[10px] tracking-wide text-[#888888]">{kpi.label}</p>
              <p className="mt-1.5 truncate text-lg font-semibold text-white">{kpi.value}</p>
            </div>
          ))}
        </div>
        {/* Section jump filters */}
        <div className="mt-5 flex flex-wrap gap-2">
          {[
            ['platforms', 'Platforms'],
            ['profile', 'Profile & Gear'],
            ['streaming', 'Streaming'],
            ['offplatform', 'Off-Platform'],
            ['subscriptions', 'Subscriptions'],
            ['stats', 'Stats & Payouts'],
            ['notes', 'Notes & Credentials'],
            ['onboarding', 'Onboarding'],
            ['raw', 'Raw Record'],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => onJump(id)}
              className="rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-[#888888] transition-colors hover:border-[#FF1493]/40 hover:text-white"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* ---------- 2. Platforms & Categories ---------- */}
      <Card id="platforms" title="Platforms & Categories" subtitle="Active platforms across streaming, off-platform, and subscriptions" icon={LineChart}>
        <div className="grid gap-4 lg:grid-cols-3">
          {[
            { title: 'Streaming', rows: streamingPlatforms },
            { title: 'Off-Platform', rows: offPlatforms },
            { title: 'Subscriptions', rows: subPlatforms },
          ].map((group) => (
            <Group key={group.title} title={group.title}>
              {group.rows.length === 0 ? (
                <p className="text-sm text-[#666666]">0 platforms</p>
              ) : (
                <div className="space-y-1.5">
                  {group.rows.map((metric) => (
                    <div key={metric.platform} className="flex items-center justify-between gap-2">
                      <span className="text-sm text-white">{metric.platform}</span>
                      <Pill
                        text={metric.status}
                        tone={metric.status === 'Active' ? 'good' : 'neutral'}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Group>
          ))}
        </div>
      </Card>

      {/* ---------- 2b. Content Vault (browsable folders, previews, downloads) ---------- */}
      <ContentVaultCard overview={overview} />

      {/* ---------- 3. Onboarding, Profile, Gear & Boundaries ---------- */}
      <Card id="profile" title="Profile, Gear & Boundaries" subtitle="Settings submitted through the model's Settings & Preferences page" icon={UserPlus}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Group title="Profile & Bio">
            <FieldRow label="Stage name" value={overview.profile.stageName || overview.streamInfo.stageName} />
            <FieldRow label="Preferred handle" value={overview.profile.preferredHandle} />
            <FieldRow label="Country" value={overview.profile.country || overview.onboarding?.country || ''} />
            <FieldRow label="Timezone" value={overview.profile.timezone || overview.streamInfo.timezone} />
            <FieldRow label="Languages" value={overview.profile.languages || overview.streamInfo.languages} />
            <FieldRow label="Contact" value={[overview.profile.contactApp, overview.profile.contactHandle].filter(Boolean).join(' · ')} />
            <FieldRow label="Vibe tags" value={overview.streamInfo.vibeTags} />
          </Group>
          <Group title="Payout Method (self-submitted)">
            <FieldRow label="Method" value={overview.payout.method || overview.payoutMethodSummary?.method || ''} />
            <FieldRow label="Account holder" value={overview.payout.accountHolder} />
            <FieldRow label="Destination" value={overview.payout.destination || overview.payoutMethodSummary?.detail || ''} />
            <FieldRow label="Currency" value={overview.payout.currency} />
          </Group>
          <Group title="Equipment & Space">
            <FieldRow label="Device" value={overview.equipment.device} />
            <FieldRow label="Camera / mic" value={overview.equipment.cameraMic} />
            <FieldRow label="Internet" value={overview.equipment.internet} />
            <FieldRow label="Lighting" value={overview.equipment.lighting} />
            <FieldRow label="Room vibe" value={overview.equipment.roomVibe} />
            <FieldRow label="Room notes" value={overview.equipment.roomNotes} />
            {overview.equipment.toys.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {overview.equipment.toys.map((toy) => (
                  <Pill key={toy.id} text={toy.name + (toy.status === 'Ready' ? ' · ready' : ' · setup')} tone={toy.status === 'Ready' ? 'good' : 'warn'} />
                ))}
              </div>
            )}
          </Group>
          <Group title="Streaming Space & Outfits">
            {(['tech', 'toys', 'room', 'outfits'] as const).map((groupKey) => {
              const items = overview.space[groupKey];
              if (items.length === 0) return null;
              return (
                <div key={groupKey} className="mb-2 last:mb-0">
                  <p className="mb-1 text-xs capitalize text-[#888888]">{groupKey}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((item) => (
                      <Pill key={item.id} text={item.label} tone={item.status === 'ready' ? 'good' : 'warn'} />
                    ))}
                  </div>
                </div>
              );
            })}
            <FieldRow label="Room notes" value={overview.space.roomNotes} />
          </Group>
          <Group title="Privacy & Boundaries">
            {overview.privacy.blockedRegions.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {overview.privacy.blockedRegions.map((region) => (
                  <Pill key={region} text={'Blocked: ' + region} tone="accent" />
                ))}
              </div>
            ) : (
              <FieldRow label="Geo-blocks" value="" />
            )}
            {overview.privacy.boundaries.length > 0 ? (
              <div className="mt-2 space-y-1">
                {overview.privacy.boundaries.map((boundary) => (
                  <p key={boundary} className="text-sm font-medium text-white">• {boundary}</p>
                ))}
              </div>
            ) : (
              <FieldRow label="Hard boundaries" value="" />
            )}
            <FieldRow label="Privacy notes" value={overview.privacy.privacyNotes} />
          </Group>
          <Group title="Notification Preferences">
            <div className="grid grid-cols-2 gap-2">
              {([
                ['Shift reminders', overview.notifications.shiftReminders],
                ['Order alerts', overview.notifications.orderAlerts],
                ['Payout alerts', overview.notifications.payoutAlerts],
                ['Competition alerts', overview.notifications.competitionAlerts],
              ] as const).map(([label, on]) => (
                <Pill key={label} text={label + (on ? ': on' : ': off')} tone={on ? 'good' : 'neutral'} />
              ))}
            </div>
          </Group>
        </div>
      </Card>

      {/* ---------- 4. Streaming Schedule & Vault ---------- */}
      <Card id="streaming" title="Streaming Schedule & Vault" subtitle="Booked shifts and uploaded streaming content" icon={Video}>
        <div className="space-y-4">
          <Group title="Booked Shifts">
            {overview.bookings.length === 0 ? (
              <p className="text-sm text-[#666666]">0 shifts booked</p>
            ) : (
              <div className="space-y-2">
                {overview.bookings.map((booking) => (
                  <div key={booking.id} className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">
                        {booking.weekday} · {booking.date}
                      </p>
                      <span className="text-xs text-[#888888]">
                        {booking.start} – {booking.end}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#888888]">{booking.platforms.join(', ') || '—'}</p>
                    {safeTrim(booking.note) && <p className="mt-1 text-sm text-[#CCCCCC]">{booking.note}</p>}
                  </div>
                ))}
              </div>
            )}
          </Group>
          <Group title="Content Vault">
            {overview.streamContent.length === 0 ? (
              <p className="text-sm text-[#666666]">0 items uploaded</p>
            ) : (
              <div className="space-y-1.5">
                {overview.streamContent.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-white">{item.name}</p>
                      <p className="text-xs text-[#888888]">
                        {(FOLDER_TITLE[item.folder] ?? item.folder) + (item.platform ? ' · ' + item.platform : '')}
                      </p>
                    </div>
                    <Pill text={item.kind} />
                  </div>
                ))}
              </div>
            )}
          </Group>
        </div>
      </Card>

      {/* ---------- 5. Off-Platform Hub ---------- */}
      <Card id="offplatform" title="Off-Platform Hub" subtitle="Live updates, vault folders, voice notes & fan calls" icon={MessageCircle}>
        {overview.offContent.length === 0 &&
        overview.offLiveUpdates.length === 0 &&
        overview.offCalls.length === 0 &&
        overview.offNotes.length === 0 &&
        overview.offIdeas.length === 0 ? (
          <EmptyNote text="Not submitted yet — nothing on the Off-Platform page." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {overview.offLiveUpdates.length > 0 && (
              <Group title="Live Status Updates">
                <div className="space-y-2">
                  {overview.offLiveUpdates.map((update) => (
                    <p key={update.id} className="rounded-lg bg-white/5 px-3 py-2 text-sm text-[#CCCCCC]">
                      {update.text}
                      <span className="mt-1 block text-xs text-[#666666]">{update.created_at}</span>
                    </p>
                  ))}
                </div>
              </Group>
            )}
            {overview.offContent.length > 0 && (
              <Group title="Content & Voice Note Folders">
                <div className="space-y-1.5">
                  {overview.offContent.map((item) => (
                    <div key={item.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm text-white">{item.name}</p>
                        <Pill text={item.kind} />
                      </div>
                      <p className="mt-0.5 text-xs text-[#888888]">
                        {folderLabelOff(item.folder) + (item.platform ? ' · ' + item.platform : '')}
                      </p>
                      {safeTrim(item.description) && <p className="mt-1 text-sm text-[#CCCCCC]">{item.description}</p>}
                      {safeTrim(item.fanName) && <Pill text={'Fan: ' + item.fanName} tone="accent" />}
                    </div>
                  ))}
                </div>
              </Group>
            )}
            {overview.offCalls.length > 0 && (
              <Group title="Scheduled 1-on-1 Fan Calls">
                <div className="space-y-2">
                  {overview.offCalls.map((call) => (
                    <div key={call.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                      <div>
                        <p className="text-sm text-white">{call.fanName + ' · ' + call.platform}</p>
                        <p className="text-xs text-[#888888]">
                          {[call.date, call.time, call.duration].filter((part) => safeTrim(part)).join(' · ')}
                        </p>
                        {safeTrim(call.notes) && <p className="mt-1 text-xs text-[#CCCCCC]">{call.notes}</p>}
                      </div>
                      <Pill text={call.completed ? 'Completed' : 'Upcoming'} tone={call.completed ? 'good' : 'warn'} />
                    </div>
                  ))}
                </div>
              </Group>
            )}
            {(overview.offNotes.length > 0 || overview.offIdeas.length > 0) && (
              <Group title="Chatter Notes & Private Ideas">
                <div className="space-y-2">
                  {overview.offNotes.map((note) => (
                    <div key={note.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <p className="text-sm font-medium text-white">{note.title || 'Untitled note'}</p>
                      {safeTrim(note.body) && <p className="mt-1 text-sm text-[#888888]">{note.body}</p>}
                    </div>
                  ))}
                  {overview.offIdeas.map((idea) => (
                    <div key={idea.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white">{idea.title || 'Untitled idea'}</p>
                        <Pill text={idea.kind} />
                      </div>
                      {safeTrim(idea.body) && <p className="mt-1 text-sm text-[#888888]">{idea.body}</p>}
                    </div>
                  ))}
                </div>
              </Group>
            )}
          </div>
        )}
      </Card>

      {/* ---------- 6. Subscriptions & Custom Orders ---------- */}
      <Card id="subscriptions" title="Subscriptions & Custom Orders" subtitle="Subscription vault folders and custom fan orders" icon={Heart}>
        {overview.subContent.length === 0 && overview.subOrders.length === 0 && overview.subNotes.length === 0 && overview.subIdeas.length === 0 ? (
          <EmptyNote text="Not submitted yet — nothing on the Subscriptions page." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {overview.subContent.length > 0 && (
              <Group title="Subscription Vault">
                <div className="space-y-1.5">
                  {overview.subContent.map((item) => (
                    <div key={item.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm text-white">{item.name}</p>
                        <Pill text={item.kind} />
                      </div>
                      <p className="mt-0.5 text-xs text-[#888888]">
                        {folderLabelSub(item.folder) + (item.platform ? ' · ' + item.platform : '')}
                      </p>
                      {safeTrim(item.description) && <p className="mt-1 text-sm text-[#CCCCCC]">{item.description}</p>}
                      {safeTrim(item.fanName) && <Pill text={'Fan: ' + item.fanName} tone="accent" />}
                    </div>
                  ))}
                </div>
              </Group>
            )}
            {overview.subOrders.length > 0 && (
              <Group title="Custom Fan Orders">
                <div className="space-y-2">
                  {overview.subOrders.map((order) => (
                    <div key={order.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-white">{order.fanName + ' · ' + order.platform + ' · ' + order.tier}</p>
                        <Pill text={order.completed ? 'Completed' : 'Pending'} tone={order.completed ? 'good' : 'warn'} />
                      </div>
                      {safeTrim(order.request) && <p className="mt-1 text-sm text-[#888888]">{order.request}</p>}
                      {safeTrim(order.dueDate) && <p className="mt-0.5 text-xs text-[#666666]">Due {order.dueDate}</p>}
                    </div>
                  ))}
                </div>
              </Group>
            )}
            {(overview.subNotes.length > 0 || overview.subIdeas.length > 0) && (
              <Group title="Page Notes & Ideas">
                <div className="space-y-2">
                  {overview.subNotes.map((note) => (
                    <div key={note.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white">{note.title || 'Untitled note'}</p>
                        <Pill text={note.category} />
                      </div>
                      {safeTrim(note.body) && <p className="mt-1 text-sm text-[#888888]">{note.body}</p>}
                    </div>
                  ))}
                  {overview.subIdeas.map((idea) => (
                    <div key={idea.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white">{idea.title || 'Untitled idea'}</p>
                        <Pill text={idea.category} />
                      </div>
                      {safeTrim(idea.body) && <p className="mt-1 text-sm text-[#888888]">{idea.body}</p>}
                    </div>
                  ))}
                </div>
              </Group>
            )}
          </div>
        )}
      </Card>

      {/* ---------- 7. Statistics, Payouts & Goals ---------- */}
      <Card id="stats" title="Statistics, Payouts & Goals" subtitle="Earnings breakdown, payout tracker & personal goals" icon={Wallet}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Group title="Earnings by Platform">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-left text-xs text-[#888888]">
                    <th className="py-2 pr-3 font-medium">Platform</th>
                    <th className="py-2 pr-3 text-right font-medium">Gross</th>
                    <th className="py-2 text-right font-medium">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.metrics.filter((metric) => metric.gross > 0 || metric.net > 0).length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-sm text-[#666666]">No earnings recorded yet.</td>
                    </tr>
                  ) : (
                    overview.metrics
                      .filter((metric) => metric.gross > 0 || metric.net > 0)
                      .map((metric) => (
                        <tr key={metric.platform} className="border-b border-white/5 last:border-0">
                          <td className="py-2 pr-3 text-white">{metric.platform}</td>
                          <td className="py-2 pr-3 text-right text-white">{formatCurrency(metric.gross)}</td>
                          <td className="py-2 text-right text-white">{formatCurrency(metric.net)}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Pill text={'Hours: ' + overview.activity.streamingHours + 'h'} tone="accent" />
              <Pill text={'Shifts done: ' + overview.activity.shiftsCompleted} tone="accent" />
              <Pill text={'Off-platform: ' + overview.activity.offPlatformActivity} />
              <Pill text={'Subscriptions: ' + overview.activity.subscriptionActivity} />
            </div>
          </Group>
          <Group title="Payout Tracker (self-recorded)">
            {overview.statPayouts.length === 0 ? (
              <p className="text-sm text-[#666666]">0 payouts recorded</p>
            ) : (
              <div className="space-y-2">
                {overview.statPayouts.map((payout) => (
                  <div key={payout.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <div>
                      <p className="text-sm font-medium text-white">{formatCurrency(payout.amount)}</p>
                      <p className="text-xs text-[#888888]">{safeTrim(payout.method) || '—'}</p>
                    </div>
                    <span className="text-xs text-[#888888]">{safeTrim(payout.issuedAt) || '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </Group>
          <Group title="Agency Revenue Entries (logged by admin)">
            {revenueEntries.length === 0 ? (
              <p className="text-sm text-[#666666]">No agency revenue entries recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs text-[#888888]">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Platform</th>
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 text-right font-medium">Gross</th>
                      <th className="py-2 text-right font-medium">Split</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revenueEntries.map((entry) => (
                      <tr key={entry.id} className="border-b border-white/5 last:border-0">
                        <td className="py-2 pr-3 text-[#888888]">{entry.entry_date || '—'}</td>
                        <td className="py-2 pr-3 text-white">{entry.platform}</td>
                        <td className="py-2 pr-3 text-[#888888]">{entry.source || '—'}</td>
                        <td className="py-2 pr-3 text-right text-white">{formatCurrency(entry.gross_usd)}</td>
                        <td className="py-2 text-right text-[#888888]">{entry.agency_pct}% agency</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Group>
          <Group title="Personal Goals & Milestones">
            {overview.goals.length === 0 ? (
              <p className="text-sm text-[#666666]">No goals set yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.goals.map((goal) => {
                  const target = Number(goal.target) || 0;
                  const progress = target > 0 ? Math.min(100, Math.round(((goal.unit === '$' ? net : overview.activity.streamingHours) / target) * 100)) : 0;
                  return (
                    <div key={goal.id} className="rounded-lg bg-white/5 px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-white">{safeTrim(goal.title) || goal.type}</p>
                        <span className="text-xs text-[#888888]">
                          {goal.unit === '$' ? formatCurrency(target) : target + ' ' + goal.unit}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full" style={{ width: Math.min(progress, 100) + '%', backgroundColor: ACCENT }} />
                      </div>
                      <p className="mt-1 text-xs text-[#666666]">{progress}% toward goal</p>
                    </div>
                  );
                })}
              </div>
            )}
          </Group>
          <Group title="Payout Status (agency)">
            <FieldRow label="Current stage" value={overview.adminPayoutStatus} />
          </Group>
        </div>
      </Card>

      {/* ---------- 8. Notes, Ideas, Meetings & Credentials ---------- */}
      <Card id="notes" title="Notes, Meetings & Credentials" subtitle="All synced notes, booked meetings & saved logins" icon={KeyRound}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Group title="Statistics Notes">
            {overview.statNotes.length === 0 ? (
              <p className="text-sm text-[#666666]">No notes yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.statNotes.map((note) => (
                  <div key={note.id} className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">{note.title || 'Untitled note'}</p>
                      <Pill text={note.category} />
                    </div>
                    {safeTrim(note.body) && <p className="mt-1 text-sm text-[#888888]">{note.body}</p>}
                  </div>
                ))}
              </div>
            )}
          </Group>
          <Group title="Competition Notes & Entries">
            {overview.compNotes.length === 0 && Object.values(overview.joined).every((joined) => !joined) ? (
              <p className="text-sm text-[#666666]">No competition activity yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.compNotes.map((note) => (
                  <div key={note.id} className="rounded-lg bg-white/5 px-3 py-2">
                    <p className="text-sm font-medium text-white">{note.title || 'Untitled note'}</p>
                    {safeTrim(note.body) && <p className="mt-1 text-sm text-[#888888]">{note.body}</p>}
                  </div>
                ))}
                {Object.entries(overview.joined)
                  .filter(([, joined]) => joined)
                  .map(([id]) => (
                    <Pill key={id} text={'Joined: ' + competitionTitle(id)} tone="accent" />
                  ))}
                {Object.entries(overview.claims)
                  .filter(([, claimed]) => claimed)
                  .map(([id]) => (
                    <Pill key={id} text={'Reward claimed: ' + competitionTitle(id)} tone="good" />
                  ))}
              </div>
            )}
          </Group>
          <Group title="Stream Ideas">
            {overview.streamIdeas.length === 0 ? (
              <p className="text-sm text-[#666666]">No ideas saved yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.streamIdeas.map((idea) => (
                  <div key={idea.id} className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">{idea.title || 'Untitled idea'}</p>
                      <Pill text={idea.category} />
                    </div>
                    {safeTrim(idea.details) && <p className="mt-1 text-sm text-[#888888]">{idea.details}</p>}
                  </div>
                ))}
              </div>
            )}
          </Group>
          <Group title="Booked Agency Meetings">
            {overview.meetings.length === 0 ? (
              <p className="text-sm text-[#666666]">No meetings scheduled.</p>
            ) : (
              <div className="space-y-2">
                {overview.meetings.map((meeting) => (
                  <div key={meeting.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <div>
                      <p className="text-sm font-medium text-white">{meeting.type}</p>
                      <p className="text-xs text-[#888888]">{[meeting.date, meeting.time, meeting.platform].join(' · ')}</p>
                      {safeTrim(meeting.topic) && <p className="mt-1 text-sm text-[#CCCCCC]">{meeting.topic}</p>}
                    </div>
                    <Pill text={meeting.status} tone={STATUS_TONE[meeting.status] ?? 'neutral'} />
                  </div>
                ))}
              </div>
            )}
          </Group>
          <Group title="Saved Platform Credentials">
            {overview.logins.length === 0 ? (
              <p className="text-sm text-[#666666]">No logins saved yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs text-[#888888]">
                      <th className="py-2 pr-3 font-medium">Platform</th>
                      <th className="py-2 pr-3 font-medium">Handle</th>
                      <th className="py-2 pr-3 font-medium">Password</th>
                      <th className="py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.logins.map((login) => (
                      <tr key={login.id} className="border-b border-white/5 last:border-0">
                        <td className="py-2 pr-3 text-white">{login.platform}</td>
                        <td className="py-2 pr-3 text-[#888888]">{safeTrim(login.handle) || '—'}</td>
                        <td className="py-2 pr-3"><SecretValue value={safeTrim(login.password)} /></td>
                        <td className="py-2 text-right">
                          <Pill text={login.status} tone={STATUS_TONE[login.status] ?? 'neutral'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Group>
          <Group title="Verification & 2FA Status">
            {overview.verifications.length === 0 && overview.securityNotes.length === 0 ? (
              <p className="text-sm text-[#666666]">Not submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.verifications.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                    <div>
                      <p className="text-sm text-white">{item.title}</p>
                      {safeTrim(item.note) && <p className="text-xs text-[#888888]">{item.note}</p>}
                    </div>
                    <Pill text={item.status} tone={STATUS_TONE[item.status] ?? 'neutral'} />
                  </div>
                ))}
                {overview.securityNotes.map((note) => (
                  <div key={note.id} className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">{note.title || 'Untitled note'}</p>
                      <Pill text={note.category} />
                    </div>
                    {safeTrim(note.body) && <p className="mt-1 text-sm text-[#888888]">{note.body}</p>}
                  </div>
                ))}
              </div>
            )}
          </Group>
          {(overview.bookmarks.length > 0 || overview.downloads.length > 0) && (
            <Group title="Library Activity">
              <div className="flex flex-wrap gap-1.5">
                {bookmarkTitles(overview.bookmarks).map((title) => (
                  <Pill key={'bm-' + title} text={'Saved: ' + title} tone="accent" />
                ))}
                {bookmarkTitles(overview.downloads).map((title) => (
                  <Pill key={'dl-' + title} text={'Downloaded: ' + title} />
                ))}
              </div>
            </Group>
          )}
        </div>
      </Card>

      {/* ---------- 9. Raw record inspector (zero-omission guarantee) ---------- */}
      <RawRecordCard creatorId={creator.id} />

      {/* ---------- Onboarding submission ---------- */}
      <Card id="onboarding" title="Onboarding Submission" subtitle="Checklist answers submitted through the model portal" icon={BookOpen}>
        {!overview.onboarding ? (
          <EmptyNote text="Not submitted yet — no onboarding record for this model." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Group title="Identity & Accounts">
              <FieldRow label="Setup path" value={overview.onboarding.setupPath.replace(/_/g, ' ')} />
              <FieldRow label="Stage name" value={overview.onboarding.stageName} />
              <FieldRow label="Handle" value={overview.onboarding.handle} />
              <FieldRow label="Country" value={overview.onboarding.country} />
              <FieldRow
                label="Geo-blocked regions"
                value={overview.onboarding.geoRegions.length > 0 ? overview.onboarding.geoRegions.join(', ') : ''}
              />
              <FieldRow
                label="Streaming platforms"
                value={overview.onboarding.streamingPlatforms.join(', ')}
              />
              <FieldRow
                label="Subscription pages"
                value={overview.onboarding.subscriptionPlatforms.join(', ')}
              />
              <FieldRow label="Submitted" value={overview.onboarding.submitted} />
            </Group>
            <Group title="Verification, Starter Content & Week">
              <FieldRow label="ID document (front)" value={overview.onboarding.idDocumentFront || 'not uploaded'} />
              <FieldRow label="ID document (back)" value={overview.onboarding.idDocumentBack || 'not uploaded'} />
              <FieldRow label="Verification selfie" value={overview.onboarding.verificationSelfie || 'not uploaded'} />
              <FieldRow label="Starter photos" value={overview.onboarding.photoCount > 0 ? overview.onboarding.photoCount + ' uploaded' : '0 uploaded'} />
              <FieldRow label="Starter videos" value={overview.onboarding.videoCount > 0 ? overview.onboarding.videoCount + ' uploaded' : '0 uploaded'} />
              <FieldRow
                label="Booked week"
                value={
                  overview.onboarding.bookedDays.length > 0
                    ? overview.onboarding.bookedDays.length + ' of 7 days booked'
                    : 'not booked'
                }
              />
              {overview.onboarding.bookedDays.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {overview.onboarding.bookedDays.map((day) => (
                    <div key={day.date} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                      <p className="text-sm font-medium text-white">{day.date}</p>
                      <span className="text-xs text-[#888888]">{day.start} – {day.end}</span>
                    </div>
                  ))}
                </div>
              )}
            </Group>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------- Raw record inspector ---------- */

function RawRecordCard({ creatorId }: { creatorId: string }) {
  const [open, setOpen] = useState(false);
  const record = collectRawModelRecord(creatorId);
  const tableRowCount = record.tables.reduce((sum, entry) => sum + entry.matched, 0);

  const renderValue = (value: unknown) => {
    if (typeof value === 'string') return <span className="break-all text-[#CCCCCC]">{value}</span>;
    return <pre className="overflow-x-auto whitespace-pre-wrap break-all text-xs text-[#CCCCCC]">{JSON.stringify(value, null, 2)}</pre>;
  };

  return (
    <Card
      id="raw"
      title="Raw Model Record Inspector"
      subtitle={'Every stored key and value bound to this model — ' + record.kv.length + ' snapshot entries · ' + tableRowCount + ' table rows · ' + record.browserKeys.length + ' browser keys'}
      icon={TerminalSquare}
    >
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-4 py-2 text-sm text-[#CCCCCC] transition-colors hover:border-[#FF1493]/40 hover:text-white"
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {open ? 'Hide raw record' : 'Show raw record'}
      </button>
      {open && (
        <div className="mt-4 space-y-5">
          {record.kv.length === 0 && record.tables.length === 0 && record.browserKeys.length === 0 && (
            <EmptyNote text="No stored records found for this model yet. Data appears here the moment the model saves anything in their portal." />
          )}
          {record.tables.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: ACCENT }}>
                Snapshot table rows
              </p>
              <div className="space-y-2">
                {record.tables.map((entry) => (
                  <div key={entry.table} className="rounded-lg border border-white/5 bg-black/40 p-3">
                    <p className="mb-2 font-mono text-xs text-[#888888]">
                      {entry.table} — {entry.matched} of {entry.total} rows
                    </p>
                    <div className="space-y-2">
                      {entry.rows.map((row, index) => (
                        <div key={index} className="rounded border border-white/5 bg-black/60 p-2">
                          {renderValue(pruneForDisplay(row))}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {([
            ['Snapshot key-value entries', record.kv],
            ['Browser storage keys', record.browserKeys],
          ] as const).map(([label, entries]) =>
            entries.length > 0 ? (
              <div key={label}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: ACCENT }}>
                  {label} ({entries.length})
                </p>
                <div className="space-y-2">
                  {entries.map(({ key, value }) => (
                    <div key={key} className="rounded-lg border border-white/5 bg-black/40 p-3">
                      <p className="mb-1 font-mono text-xs text-[#888888]">{key}</p>
                      {renderValue(pruneForDisplay(value))}
                    </div>
                  ))}
                </div>
              </div>
            ) : null,
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- Content Vault (browsable folders, previews, downloads) ---------- */

const KIND_ICONS: Record<string, React.ComponentType<{ size?: number | string; className?: string; style?: React.CSSProperties }>> = {
  photo: ImageIcon,
  video: Play,
  audio: Music,
  text: FileText,
};

function ContentVaultCard({ overview }: { overview: ModelOverview }) {
  const vault = buildVault(overview);
  const [category, setCategory] = useState<'All' | VaultCategory>('All');
  const [activeKey, setActiveKey] = useState<string>('');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | VaultKind>('all');
  const [selected, setSelected] = useState<VaultItem | null>(null);
  const [flash, setFlash] = useState('');

  const notify = (message: string) => {
    setFlash(message);
    window.setTimeout(() => setFlash(''), 2500);
  };

  const categories: Array<'All' | VaultCategory> = ['All', 'Streaming', 'Off-Platform', 'Subscriptions'];
  const visible = vault.filter((platform) => category === 'All' || platform.category === category);
  const totalCount = vault.reduce((sum, platform) => sum + platform.itemCount, 0);

  const activePlatform = visible.find((platform) => platform.folders.some((folder) => folder.key === activeKey))
    ?? visible.find((platform) => platform.itemCount > 0)
    ?? null;
  const currentKey = activePlatform?.folders.some((folder) => folder.key === activeKey)
    ? activeKey
    : activePlatform?.folders[0]?.key ?? '';

  const currentFolder = activePlatform?.folders.find((folder) => folder.key === currentKey) ?? null;
  const filteredItems = (currentFolder?.items ?? []).filter((item) => {
    const matchesKind = kindFilter === 'all' || item.kind === kindFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.fanName.toLowerCase().includes(query);
    return matchesKind && matchesSearch;
  });

  const handleItemDownload = (item: VaultItem) => {
    const result: DownloadResult = downloadVaultItem(item);
    if (result === 'started') notify('Downloading "' + item.name + '"…');
    else if (result === 'metadata') notify('Media expired — downloaded the metadata record instead.');
    else notify('Download failed — please try again.');
  };

  const handleFolderDownload = () => {
    if (!currentFolder) return;
    notify(downloadFolderMetadata(currentFolder) ? 'Folder metadata downloaded.' : 'Download failed — please try again.');
  };

  return (
    <Card
      id="vault"
      title="Content Vault"
      subtitle={'Every uploaded file and record across all platforms — ' + totalCount + (totalCount === 1 ? ' item' : ' items')}
      icon={FolderOpen}
    >
      {totalCount === 0 ? (
        <EmptyNote text="Not submitted yet — no uploads across the Streaming, Off-Platform, or Subscriptions vaults." />
      ) : (
        <div className="space-y-4">
          {/* Category filter pills + search */}
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((entry) => (
              <button
                key={entry}
                onClick={() => {
                  setCategory(entry);
                  setActiveKey('');
                }}
                className={
                  'rounded-full border px-3 py-1.5 text-xs transition-colors ' +
                  (category === entry
                    ? 'border-[#FF1493]/50 bg-[#FF1493]/15 text-[#FF1493]'
                    : 'border-white/10 bg-black/40 text-[#888888] hover:text-white')
                }
              >
                {entry}
              </button>
            ))}
            <div className="relative ml-auto w-full sm:w-56">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#666666]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search this folder…"
                className="w-full rounded-lg border border-white/10 bg-black/50 py-2 pl-8 pr-3 text-sm text-white placeholder:text-[#666666] outline-none transition-colors focus:border-[#FF1493]/60"
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
            {/* Folder tree: category -> platform -> folder with counts */}
            <div className="space-y-3 rounded-xl border border-white/5 bg-black/40 p-4">
              {visible.filter((platform) => platform.itemCount > 0).length === 0 ? (
                <p className="text-sm text-[#666666]">0 items in this category</p>
              ) : (
                visible
                  .filter((platform) => platform.itemCount > 0)
                  .map((platform) => (
                    <div key={platform.category + '::' + platform.platform}>
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-[#888888]">
                        {platform.category} · {platform.platform}
                      </p>
                      <div className="space-y-0.5">
                        {platform.folders.map((folder) => (
                          <button
                            key={folder.key}
                            onClick={() => setActiveKey(folder.key)}
                            className={
                              'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ' +
                              (folder.key === currentKey
                                ? 'bg-[#FF1493]/15 font-medium text-[#FF1493]'
                                : 'text-[#CCCCCC] hover:bg-white/5 hover:text-white')
                            }
                          >
                            <span className="truncate">{folder.title}</span>
                            <span className="shrink-0 text-xs text-[#666666]">{folder.items.length}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
              )}
            </div>

            {/* Folder contents */}
            <div className="space-y-3 rounded-xl border border-white/5 bg-black/40 p-4">
              {currentFolder ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#888888]">
                        {currentFolder.category} › {currentFolder.platform}
                      </p>
                      <p className="text-base font-semibold text-white">{currentFolder.title}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['all', 'photo', 'video', 'audio', 'text'] as const).map((entry) => (
                        <button
                          key={entry}
                          onClick={() => setKindFilter(entry)}
                          className={
                            'rounded-full border px-2.5 py-1 text-xs capitalize transition-colors ' +
                            (kindFilter === entry
                              ? 'border-[#FF1493]/50 bg-[#FF1493]/15 text-[#FF1493]'
                              : 'border-white/10 text-[#888888] hover:text-white')
                          }
                        >
                          {entry === 'all' ? 'All types' : entry}
                        </button>
                      ))}
                      <button
                        onClick={handleFolderDownload}
                        className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-[#CCCCCC] transition-colors hover:border-[#FF1493]/40 hover:text-white"
                      >
                        <FolderDown size={13} /> Download Folder
                      </button>
                    </div>
                  </div>

                  {filteredItems.length === 0 ? (
                    <p className="text-sm text-[#666666]">0 items match this search or filter.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredItems.map((item) => {
                        const KindIcon = KIND_ICONS[item.kind] ?? FileText;
                        return (
                          <div key={item.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#111111]">
                            <div className="flex h-32 items-center justify-center bg-black/60">
                              {item.kind === 'photo' && safeTrim(item.src) ? (
                                <img src={item.src} alt={item.name} className="h-full w-full object-cover" />
                              ) : item.kind === 'video' && safeTrim(item.src) ? (
                                <video src={item.src} controls className="h-full w-full" preload="metadata" />
                              ) : item.kind === 'audio' && safeTrim(item.src) ? (
                                <audio src={item.src} controls className="w-[90%]" />
                              ) : (
                                <KindIcon size={26} className="text-[#555555]" />
                              )}
                            </div>
                            <div className="space-y-1.5 p-3">
                              <div className="flex items-start justify-between gap-2">
                                <p className="min-w-0 flex-1 truncate text-sm font-medium text-white">{item.name}</p>
                                <Pill text={item.kind} />
                              </div>
                              <p className="text-xs text-[#888888]">
                                {item.folderPath + (item.createdAt ? ' · ' + item.createdAt.slice(0, 10) : '')}
                              </p>
                              {safeTrim(item.description) && (
                                <p className="line-clamp-2 text-xs text-[#CCCCCC]">{item.description}</p>
                              )}
                              <div className="flex items-center justify-between gap-2 pt-1">
                                {safeTrim(item.fanName) ? (
                                  <Pill text={'Fan: ' + item.fanName} tone="accent" />
                                ) : (
                                  <span />
                                )}
                                <button
                                  onClick={() => setSelected(item)}
                                  className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-[#CCCCCC] transition-colors hover:border-[#FF1493]/40 hover:text-white"
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-[#666666]">Select a folder to browse its contents.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {safeTrim(flash) && (
        <p className="mt-4 rounded-lg border border-[#FF1493]/30 bg-[#FF1493]/10 px-3 py-2 text-xs text-white">{flash}</p>
      )}

      {selected && (
        <VaultItemModal
          item={selected}
          onClose={() => setSelected(null)}
          onDownload={() => handleItemDownload(selected)}
        />
      )}
    </Card>
  );
}

function VaultItemModal({ item, onClose, onDownload }: { item: VaultItem; onClose: () => void; onDownload: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0A0A0A] shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0A0A0A]/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{item.name}</p>
            <p className="text-xs text-[#888888]">
              {item.category} › {item.platform} › {item.folderPath}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onDownload}
              className="flex items-center gap-1.5 rounded-lg bg-[#FF1493] px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
            >
              <Download size={13} /> Download
            </button>
            <button onClick={onClose} aria-label="Close preview" className="rounded-lg p-2 text-[#888888] transition-colors hover:bg-white/5 hover:text-white">
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-center overflow-hidden rounded-xl bg-black/60">
            {item.kind === 'photo' && safeTrim(item.src) ? (
              <img src={item.src} alt={item.name} className="max-h-[55vh] w-auto object-contain" />
            ) : item.kind === 'video' && safeTrim(item.src) ? (
              <video src={item.src} controls className="max-h-[55vh] w-full" />
            ) : item.kind === 'audio' && safeTrim(item.src) ? (
              <audio src={item.src} controls className="w-full py-4" />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-2 px-6 text-center text-[#555555]">
                <FileText size={26} />
                <p className="text-sm">No media preview available — Download saves the metadata record instead.</p>
              </div>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <FieldRow label="Type" value={item.kind} />
            <FieldRow label="Uploaded" value={item.createdAt ? item.createdAt.slice(0, 10) : ''} />
            <FieldRow label="Fan tag" value={item.fanName} />
            <FieldRow label="Size" value={item.size > 0 ? Math.max(1, Math.round(item.size / 1024)) + ' KB' : ''} />
          </div>
          {safeTrim(item.description) && (
            <div className="rounded-xl border border-white/5 bg-black/40 p-4">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide" style={{ color: ACCENT }}>Description</p>
              <p className="text-sm leading-relaxed text-[#CCCCCC]">{item.description}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
