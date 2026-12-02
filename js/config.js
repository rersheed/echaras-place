import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// Public (publishable) keys — safe to be in the website.
export const SUPABASE_URL = 'https://zrjgzwavaxgnezbbokcw.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_2CYQPq0Dx5-LP46TP1isMA_7vdkR0UU';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

export const naira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
}
