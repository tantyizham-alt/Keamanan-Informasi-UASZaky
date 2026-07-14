import { createClient } from '@supabase/supabase-js';

// Sanitize Supabase URL to extract only the protocol + host
const sanitizeSupabaseUrl = (inputUrl) => {
  if (!inputUrl) return '';
  try {
    const trimmed = inputUrl.trim();
    const parsed = new URL(trimmed);
    return parsed.origin; // e.g., converts "https://xyz.supabase.co/rest/v1" to "https://xyz.supabase.co"
  } catch (e) {
    let clean = inputUrl.trim();
    if (clean.endsWith('/')) {
      clean = clean.slice(0, -1);
    }
    return clean;
  }
};

// Retrieve credentials from environment variables or localStorage
export const getSupabaseConfig = () => {
  const envUrl = sanitizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

  const localUrl = sanitizeSupabaseUrl(localStorage.getItem('supabase_url'));
  const localKey = localStorage.getItem('supabase_anon_key')?.trim() || '';

  return {
    url: envUrl || localUrl || '',
    anonKey: envKey || localKey || '',
    isConfigured: !!((envUrl && envKey) || (localUrl && localKey)),
    isFromEnv: !!(envUrl && envKey)
  };
};

let supabaseInstance = null;

// Returns the active Supabase client instance, or null if not configured yet
export const getSupabaseClient = () => {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) return null;
  
  if (!supabaseInstance) {
    supabaseInstance = createClient(url, anonKey);
  }
  return supabaseInstance;
};

// Update credentials (e.g. from UI settings panel)
export const resetSupabaseClient = (url, anonKey) => {
  if (url && anonKey) {
    const cleanUrl = sanitizeSupabaseUrl(url);
    const cleanKey = anonKey.trim();
    localStorage.setItem('supabase_url', cleanUrl);
    localStorage.setItem('supabase_anon_key', cleanKey);
    supabaseInstance = createClient(cleanUrl, cleanKey);
  } else {
    localStorage.removeItem('supabase_url');
    localStorage.removeItem('supabase_anon_key');
    supabaseInstance = null;
  }
};
