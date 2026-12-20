// Public client configuration. The anon/publishable key is safe to expose in a
// browser bundle — Supabase Row Level Security is the security boundary.
// The service-role key is NEVER included here (it lives in the worker env only).

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://ruiybftuxfutqrzxorlg.supabase.co';

export const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ1aXliZnR1eGZ1dHFyenhvcmxnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYxNjk3MDQsImV4cCI6MjA4MTc0NTcwNH0.38OX3IOv0e80asyMN_siPOoZX9xGDw4v56rHowndFoc';

export const APP_NAME = 'SIAM WA AUTOMATION X';
