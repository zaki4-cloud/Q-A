import { createClient } from '@supabase/supabase-js';
import { AudioUrls, ThemeId } from '../types';

export const SUPABASE_URL = 'https://jzlnwdqrworyovzpfzuy.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_1TW4MLWtF1m2sfiW7JcC0Q_g0h214_h';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

export async function uploadImageAsset(
  file: File,
  folder: 'questions' | 'options' | 'stages' = 'questions'
): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const safeName = Date.now() + '_' + Math.random().toString(36).slice(2, 9) + '.' + ext;
  const filePath = folder + '/' + safeName;

  const { error: uploadError } = await supabase.storage
    .from('game-assets')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error('שגיאה בהעלאת התמונה: ' + uploadError.message);
  }

  const { data } = supabase.storage.from('game-assets').getPublicUrl(filePath);
  return data.publicUrl;
}

const THEME_AUDIO_CONFIG_PATH = 'theme-audio/config.json';

export async function loadGlobalThemeAudioUrls(): Promise<AudioUrls> {
  try {
    const { data } = supabase.storage.from('game-assets').getPublicUrl(THEME_AUDIO_CONFIG_PATH);
    const res = await fetch(data.publicUrl + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return {};
    return (await res.json()) as AudioUrls;
  } catch {
    return {};
  }
}

export async function saveGlobalThemeAudioUrl(themeId: ThemeId, file: File): Promise<AudioUrls> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp3';
  const filePath = 'theme-audio/' + themeId + '_' + Date.now() + '.' + ext;

  const { error: uploadError } = await supabase.storage
    .from('game-assets')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type || 'audio/mpeg',
    });

  if (uploadError) {
    throw new Error('שגיאה בהעלאת קובץ המוזיקה: ' + uploadError.message);
  }

  const { data } = supabase.storage.from('game-assets').getPublicUrl(filePath);
  const current = await loadGlobalThemeAudioUrls();
  const updated: AudioUrls = { ...current, [themeId]: data.publicUrl };

  const configBlob = new Blob([JSON.stringify(updated)], { type: 'application/json' });
  const { error: cfgErr } = await supabase.storage
    .from('game-assets')
    .upload(THEME_AUDIO_CONFIG_PATH, configBlob, {
      cacheControl: '0',
      upsert: true,
      contentType: 'application/json',
    });

  if (cfgErr) {
    throw new Error('שגיאה בשמירת הגדרת המוזיקה: ' + cfgErr.message);
  }

  return updated;
}

export async function removeGlobalThemeAudioUrl(themeId: ThemeId): Promise<AudioUrls> {
  const current = await loadGlobalThemeAudioUrls();
  const updated: AudioUrls = { ...current };
  delete updated[themeId];

  const configBlob = new Blob([JSON.stringify(updated)], { type: 'application/json' });
  await supabase.storage.from('game-assets').upload(THEME_AUDIO_CONFIG_PATH, configBlob, {
    cacheControl: '0',
    upsert: true,
    contentType: 'application/json',
  });

  return updated;
}

export function mergeAudioUrls(globalUrls: AudioUrls, gameUrls?: AudioUrls): AudioUrls {
  const merged: AudioUrls = {};
  const keys = ['middle_east', 'cyber', 'detective', 'classic', 'countdown'] as const;
  for (const k of keys) {
    const gVal = typeof globalUrls?.[k] === 'string' ? (globalUrls[k] as string).trim() : '';
    const lVal = typeof gameUrls?.[k] === 'string' ? (gameUrls[k] as string).trim() : '';
    if (gVal) merged[k] = gVal;
    else if (lVal) merged[k] = lVal;
  }
  if (gameUrls?.showTotalQuestions !== undefined) {
    merged.showTotalQuestions = gameUrls.showTotalQuestions;
  }
  return merged;
}
