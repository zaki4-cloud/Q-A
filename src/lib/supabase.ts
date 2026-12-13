import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://jzlnwdqrworyovzpfzuy.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_1TW4MLWtF1m2sfiW7JcC0Q_g0h214_h';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

export async function uploadImageAsset(file: File, folder: 'questions' | 'options' | 'stages' = 'questions'): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}.${ext}`;
  const filePath = `${folder}/${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from('game-assets')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`שגיאה בהעלאת התמונה: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from('game-assets').getPublicUrl(filePath);
  return data.publicUrl;
}
