import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Track = {
  id: string;
  title: string;
  type: 'audio' | 'video';
  meta: string;
  src: string;
  tags: string;
  vip: boolean;
  artist?: string;
  album_art?: string;
  video_url?: string;
  created_at?: string;
};

export type TickerItem = {
  text: string;
  color: 'green' | 'pink' | 'cyan';
};

export type SocialLink = {
  category: string;
  label: string;
  url: string;
};

export type HeaderButton = {
  label: string;
  url: string;
  visible: boolean;
};

export type SiteSettings = {
  id: number;
  site_name: string;
  ticker_items: TickerItem[];
  social_links: SocialLink[];
  vip_formspree_endpoint: string;
  logo_url: string;
  header_buttons: HeaderButton[];
  updated_at?: string;
};

export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  const { data, error } = await supabase
    .from('site_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return null;
  return data as SiteSettings;
}

export async function updateSiteSettings(
  updates: Partial<Omit<SiteSettings, 'id'>>
): Promise<boolean> {
  const { error } = await supabase
    .from('site_settings')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', 1);
  return !error;
}
