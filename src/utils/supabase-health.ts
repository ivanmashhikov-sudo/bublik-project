import { supabase } from '@/integrations/supabase/client';

export async function checkSupabaseConnection(): Promise<boolean> {
  const timeout = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), 5000);
  });

  const check = async (): Promise<boolean> => {
    try {
      const { error } = await supabase.from('categories').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  };

  return Promise.race([check(), timeout]);
}
