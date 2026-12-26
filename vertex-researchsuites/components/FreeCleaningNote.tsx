'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase';

export default function FreeCleaningNote() {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => { supabase.rpc('free_cleanings_left').then(({ data }: any) => setLeft(data)) }, [])
  if (left === null) return null
  return <p style={{ padding: 12, textAlign: 'center', fontWeight: 700, background: '#ffffff', color: '#111111' }}>{left > 0 ? 'Free cleanings left: ' + left + '. You will not be charged.' : 'Your 3 free cleanings are used. The price below applies.'}</p>
}
