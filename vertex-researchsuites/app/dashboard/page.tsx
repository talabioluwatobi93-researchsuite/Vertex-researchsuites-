'use client'

import { useEffect, useState, useRef } from 'react'
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation'
import TopUpButton from '../../components/TopUpButton'
import LogoutButton from '../../components/LogoutButton'
import TransactionHistory from '../../components/TransactionHistory';
import PurchaseHistory from '../../components/PurchaseHistory';
import BannerSlider from '../../components/BannerSlider';
import { checkFeatureAccess } from '@/lib/checkFeatureAccess'
import FeedbackForm from './FeedbackForm'

type BannerMessage = {
  message_text: string
}

function DashboardInner() {
  const router = useRouter()
  const [firstName, setFirstName] = useState('')

  useEffect(() => {
    const keep = () => window.history.pushState(window.history.state, '', window.location.href)
    keep()
    const onPop = () => {
      if (window.confirm('Do you want to log out?')) {
        supabase.auth.signOut().finally(() => router.replace('/login'))
      } else {
        keep()
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const [greeting, setGreeting] = useState('')
  const [messages, setMessages] = useState<BannerMessage[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [balance, setBalance] = useState<number | null>(null)
  const [serialId, setSerialId] = useState('')
  const [bunkerUnreadCount, setBunkerUnreadCount] = useState(0)
  const [flags, setFlags] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const fetchFlags = async () => {
      const { data } = await supabase.from('feature_flags').select('key, enabled')
      if (data) {
        const map: Record<string, boolean> = {}
        data.forEach((f: any) => { map[f.key] = f.enabled })
        setFlags(map)
      }
    }
    fetchFlags()
  }, [])

  useEffect(() => {
    const fetchUnreadBunkerCount = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { count } = await supabase
        .from('bunker_items')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false)
      setBunkerUnreadCount(count ?? 0)
    }
    fetchUnreadBunkerCount()
  }, [])
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.auth.getSession()
        if (!data.session) return
        await fetch('/api/referrals/link', { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token } })
      } catch {}
    })()
  }, [])

  useEffect(() => {
    let channel: any = null
    const setupRealtimeBalance = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      channel = supabase
        .channel('wallet-balance-changes')
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'wallets', filter: `id=eq.${user.id}` },
          (payload) => { setBalance(payload.new.balance ?? 0) }
        )
        .subscribe()
    }
    setupRealtimeBalance()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [])


  useEffect(() => {
    const hour = new Date().getHours()
    if (hour < 12) setGreeting('Good morning')
    else if (hour < 17) setGreeting('Good afternoon')
    else setGreeting('Good evening')

    const fetchProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .single()

        if (profile?.full_name) {
          setFirstName(profile.full_name.split(' ')[0])
        }

        const metaName = String((user.user_metadata && user.user_metadata.full_name) || '').trim()
        if (!profile?.full_name && metaName) setFirstName(metaName.split(' ')[0])

        const idPart = user.id.replace(/-/g, '').slice(0, 12).toUpperCase()
        const formatted = idPart.match(/.{1,4}/g)?.join(' ') || idPart
        setSerialId(formatted)

        const { data: wallet } = await supabase
          .from('wallets')
          .select('balance')
          .eq('id', user.id)
          .single()

        setBalance(wallet?.balance ?? 0)
      }
    }

    const fetchMessages = async () => {
      const { data } = await supabase
        .from('banner_messages')
        .select('message_text')
        .eq('is_active', true)
        .order('display_order', { ascending: true })

      if (data && data.length > 0) {
        setMessages(data)
      } else {
        setMessages([{ message_text: 'Welcome to Vertex ResearchSuite — your research journey starts here.' }])
      }
    }

    fetchProfile()
    fetchMessages()
  }, [])

  useEffect(() => {
    if (messages.length <= 1) return

    const interval = setInterval(() => {
      if (!scrollRef.current) return
      const el = scrollRef.current
      const cardWidth = el.offsetWidth * 0.85 + 12
      const nextIndex = (activeIndex + 1) % messages.length
      el.scrollTo({ left: nextIndex * cardWidth, behavior: 'smooth' })
      setActiveIndex(nextIndex)
    }, 4000)

    return () => clearInterval(interval)
  }, [activeIndex, messages.length])

  useEffect(() => {
    let heartbeatInterval: any = null;

    const sendHeartbeat = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase
        .from("user_presence")
        .upsert({ user_id: user.id, last_seen: new Date().toISOString() });
    };

    sendHeartbeat();
    heartbeatInterval = setInterval(sendHeartbeat, 30000);

    return () => {
      if (heartbeatInterval) clearInterval(heartbeatInterval);
    };
  }, []);

  const handleScroll = () => {
    if (!scrollRef.current) return
    const el = scrollRef.current
    const cardWidth = el.offsetWidth * 0.85 + 12
    const index = Math.round(el.scrollLeft / cardWidth)
    setActiveIndex(index)
  }

  const formattedBalance = balance !== null
    ? balance.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0.00'

  const featureCard = (icon: string, title: string, subtitle: string, onClick: () => void, dark?: boolean, badgeCount?: number, disabled?: boolean) => (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        backgroundColor: disabled ? '#F5F5F5' : '#ffffff',
        border: '1px solid #EEEEEE',
        borderRadius: '16px',
        padding: '18px 20px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        textAlign: 'left',
        marginBottom: '12px',
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <div style={{
          width: 'clamp(44px, 6vw, 56px)',
          height: 'clamp(44px, 6vw, 56px)',
        borderRadius: '12px',
        background: dark
          ? 'linear-gradient(135deg, #333333 0%, #555555 100%)'
          : 'linear-gradient(135deg, #F5D485 0%, #D4AF37 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
          fontSize: 'clamp(20px, 2.5vw, 26px)',
        flexShrink: 0,
      }}>
        {icon}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><p style={{ color: '#333333', fontSize: 'clamp(15px, 1.8vw, 17px)', fontWeight: 700, margin: 0 }}>{title}</p>{!!badgeCount && badgeCount > 0 && (<span style={{ backgroundColor: '#D4AF37', color: '#ffffff', fontSize: '11px', fontWeight: 700, borderRadius: '10px', padding: '1px 7px', minWidth: '18px', textAlign: 'center' }}>{badgeCount}</span>)}</div>
        <p style={{ color: disabled ? '#B33' : '#888888', fontSize: 'clamp(12px, 1.4vw, 13px)', margin: '2px 0 0', fontWeight: disabled ? 700 : 400 }}>{disabled ? 'Under Maintenance' : subtitle}</p>
      </div>
      <span style={{ color: '#B8860B', fontSize: '18px' }}>›</span>
    </button>
  )

  return (
    <div style={{ backgroundColor: '#F9F9F9', minHeight: '100vh' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
      <div style={{ padding: '24px 20px 12px' }}>
        <h1 style={{ color: '#333333', fontSize: '22px', fontWeight: 700, margin: 0 }}>
          {greeting}, {firstName || 'there'} 👋
        </h1>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{
          display: 'flex',
          overflowX: 'auto',
          scrollSnapType: 'x mandatory',
          gap: '12px',
          padding: '0 20px 16px',
          scrollbarWidth: 'none',
        }}
      >
        {messages.map((item, i) => (
          <div
            key={i}
            style={{
              flex: '0 0 85%',
              scrollSnapAlign: 'center',
              borderRadius: '16px',
              overflow: 'hidden',
              minHeight: '140px',
              border: '1px solid #B8860B',
              background: 'linear-gradient(135deg, #F5D485 0%, #D4AF37 50%, #B8860B 100%)',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <p style={{ color: '#333333', fontSize: '14px', fontWeight: 600, margin: 0 }}>
              {item.message_text}
            </p>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', paddingBottom: '24px' }}>
        {messages.map((_, i) => (
          <div
            key={i}
            style={{
              width: activeIndex === i ? '18px' : '6px',
              height: '6px',
              borderRadius: '3px',
              backgroundColor: activeIndex === i ? '#D4AF37' : '#E5D9B0',
              transition: 'all 0.2s ease',
            }}
          />
        ))}
      </div>

      <div style={{ padding: '0 20px' }}><BannerSlider placement="top" name={firstName} /></div>
        <div style={{ padding: '0 20px 30px' }}>
        <div style={{
          borderRadius: '20px',
          padding: '24px',
          background: 'linear-gradient(135deg, #F5D485 0%, #D4AF37 45%, #9C7A16 100%)',
          boxShadow: '0 8px 20px rgba(184, 134, 11, 0.35)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ color: '#333333', fontSize: '12px', fontWeight: 700, letterSpacing: '1px' }}>
              VERTEX RESEARCHSUITE
            </span>
            <span style={{ color: '#333333', fontSize: '11px', fontWeight: 600, opacity: 0.7 }}>● ● ●</span>
          </div>

          <div style={{ marginTop: '28px' }}>
            <p style={{ color: '#333333', fontSize: '11px', fontWeight: 600, margin: 0, opacity: 0.7, letterSpacing: '0.5px' }}>
              WALLET BALANCE
            </p>
            <p style={{ color: '#333333', fontSize: '28px', fontWeight: 800, margin: '4px 0 0' }}>
              ₦{formattedBalance}
            </p>
          </div>

          <div style={{ marginTop: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <p style={{ color: '#333333', fontSize: '10px', fontWeight: 600, margin: 0, opacity: 0.6, letterSpacing: '0.5px' }}>
                SERIAL ID
              </p>
              <p style={{ color: '#333333', fontSize: '14px', fontWeight: 700, margin: '2px 0 0', letterSpacing: '1px' }}>
                {serialId || '•••• •••• ••••'}
              </p>
            </div>
            <><LogoutButton /><TopUpButton /></>
              <TransactionHistory />
    <PurchaseHistory />
          </div>
        </div>
      </div>

      <div style={{ padding: '0 20px 40px' }}>
        {featureCard('📚', 'Get Research Topics & Proposals', 'Tailored to your course and institution', () => router.push('/proposals/pricing'), flags['proposals'] === false)}
            {featureCard('📊', 'Pilot Study & Reliability Test', 'Check how reliable your pilot survey results are', () => router.push('/pilot-study/pricing'), flags['pilot-study'] === false)}
                {featureCard('📈', 'Quantitative Data Analysis', 'Turn your survey data into APA-styled results', () => router.push('/quantitative-analysis/pricing'), flags['quantitative-analysis'] === false)}
                {featureCard('🔢', 'Quantitative Data Cleaning', 'Turn word answers into numbers for analysis', () => router.push('/data-cleaning/pricing'), false, 0, flags['data-cleaning'] === false)}
          {featureCard('🎨', 'Restyle Your Report', 'Convert your tables and writing to any citation style', () => router.push('/report-restyle/pricing'), false, 0, flags['report-restyle'] === false)}
                {featureCard('📝', 'Qualitative Data Analysis', 'Turn interview transcripts into themed, quoted findings', () => router.push('/qualitative-analysis/pricing'), flags['qualitative-analysis'] === false)}
        {featureCard('📦', 'My Bunker', 'View your saved research topics', () => router.push('/bunker'), true, bunkerUnreadCount, flags['bunker'] === false)}
        {featureCard('💰', 'Referral Earnings', 'Invite friends and earn rewards', () => router.push('/referrals'), false, 0, flags['referrals'] === false)}
        {featureCard('🎙️', 'Voice Transcription & Analysis', 'Upload interview audio, get transcript + notes', () => router.push('/voice-transcription/pricing'), false, 0, flags['voice-transcription'] === false)}
      </div>
    <BannerSlider placement="bottom" name={firstName} />
      <FeedbackForm />
    </div>
    </div>
  )
}

export default function DashboardWithVault() {
  return (
    <>
      <a href="/rerun" style={{ display: 'block', margin: '12px', textAlign: 'center', textDecoration: 'underline' }}>Re-run a paid analysis (free)</a>
      <a href="/vault" style={{ display: 'block', margin: '12px', padding: '14px', borderRadius: '10px', background: '#D4AF37', color: '#111111', fontWeight: 700, textAlign: 'center' }}>My Locked Analyses (pay and unlock)</a>
      <DashboardInner />
    </>
  )
}
