import { LocalDemoRepository, SiteRepository } from './localRepo';
import { SupabaseRepository } from './supabaseRepo';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const dataService: SiteRepository = isSupabaseConfigured
  ? new SupabaseRepository(supabaseUrl, supabaseAnonKey)
  : new LocalDemoRepository();
