import { supabase, type Creator } from '@/lib/supabase';
import { safeTrim } from '@/lib/strings';

export const SANDBOX_CREATOR_ID = 'sandbox-preview-model';

export interface NewCreatorInput {
  display_name: string;
  handle: string;
  email: string;
  onboarding_progress: number;
  stage: Creator['stage'];
}

export interface NormalizedModel extends Creator {
  name: string;
  stageName: string;
  phone: string;
  country: string;
  timezone: string;
  bio: string;
  notes: string;
  status: string;
  currency: string;
  photos: unknown[];
  videos: unknown[];
  platforms: unknown[];
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
}

function stringValue(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = safeTrim(source[key]);
    if (value) return value;
  }
  return '';
}

function arrayValue(source: Record<string, unknown>, key: string): unknown[] {
  return Array.isArray(source[key]) ? source[key] : [];
}

export function normalizeModel(raw: unknown): NormalizedModel {
  const source = asRecord(raw);
  const displayName = stringValue(source, 'display_name', 'name', 'stageName', 'stage_name');
  const stageName = stringValue(source, 'stageName', 'stage_name', 'display_name', 'name');
  const stageValue = stringValue(source, 'stage', 'status');
  const stage: Creator['stage'] = stageValue === 'Trial' || stageValue === 'Active' || stageValue === 'Paused'
    ? stageValue
    : 'Pre-Onboarding';

  return {
    id: stringValue(source, 'id', 'creator_id'),
    display_name: displayName,
    handle: stringValue(source, 'handle', 'username'),
    email: stringValue(source, 'email'),
    onboarding_progress: typeof source.onboarding_progress === 'number' && Number.isFinite(source.onboarding_progress)
      ? source.onboarding_progress
      : 0,
    stage,
    created_at: stringValue(source, 'created_at'),
    name: displayName,
    stageName,
    phone: stringValue(source, 'phone'),
    country: stringValue(source, 'country'),
    timezone: stringValue(source, 'timezone'),
    bio: stringValue(source, 'bio'),
    notes: stringValue(source, 'notes'),
    status: stringValue(source, 'status', 'stage'),
    currency: stringValue(source, 'currency'),
    photos: arrayValue(source, 'photos'),
    videos: arrayValue(source, 'videos'),
    platforms: arrayValue(source, 'platforms'),
  };
}

export async function loadCreators(): Promise<{
  creators: Creator[];
  source: 'supabase' | 'local' | 'merged';
}> {
  const { data, error } = await supabase
    .from('creators')
    .select('*')
    .order('created_at', { ascending: true });
  if (error || !data) return { creators: [], source: 'local' };
  return {
    creators: (data as unknown[]).map((raw: unknown) => normalizeModel(raw)).filter((creator) => creator.id),
    source: 'local',
  };
}

export async function insertCreator(input: NewCreatorInput): Promise<Creator | null> {
  const { data } = await supabase.from('creators').insert(input).select().single();
  return data ? normalizeModel(data) : null;
}

export async function updateCreator(
  id: string,
  patch: Partial<NewCreatorInput>
): Promise<Creator | null> {
  const { data } = await supabase
    .from('creators')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  return data ? normalizeModel(data) : null;
}
