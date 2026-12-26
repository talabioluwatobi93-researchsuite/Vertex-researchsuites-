'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase';

export default function PriceTag() {
  const [price, setPrice] = useState<number | null>(null)
  useEffect(() => {
    supabase.from('feature_pricing').select('price').eq('feature_name', 'quant_new_analysis').maybeSingle()
      .then(({ data }: any) => { if (data) setPrice(Number(data.price)) })
  }, [])
  return <span>{price ? '₦' + price.toLocaleString('en-NG') : 'price shown before you pay'}</span>
}
