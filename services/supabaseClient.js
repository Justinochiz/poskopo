import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim();
const supabaseAnonKey = (
  process.env.EXPO_PUBLIC_SUPABASE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

const looksValidUrl =
  supabaseUrl.startsWith('https://') && !supabaseUrl.includes('YOUR_PROJECT_ID');
const looksValidKey =
  supabaseAnonKey.length > 20 && !supabaseAnonKey.includes('YOUR_SUPABASE');

export const isSupabaseConfigured = () => Boolean(looksValidUrl && looksValidKey);

export const supabase = isSupabaseConfigured()
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
