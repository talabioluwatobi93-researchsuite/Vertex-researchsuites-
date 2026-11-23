'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

const box = { width: '100%', padding: '10px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #ccc', background: '#fff', color: '#111', fontSize: '14px', boxSizing: 'border-box' as const };

export default function FeedbackForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const send = async () => {
    setNote('');
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session ? data.session.access_token : '';
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ name, email, message }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setNote(j.error || 'Could not send your feedback.'); }
      else { setNote('Thank you, your message was sent.'); setName(''); setEmail(''); setMessage(''); }
    } catch (e) {
      setNote('Could not send your feedback.');
    }
    setBusy(false);
  };

  return (
    <div style={{ padding: '0 20px 30px' }}>
      <h3 style={{ margin: '0 0 6px', fontSize: '16px' }}>Send feedback</h3>
      <p style={{ margin: '0 0 12px', fontSize: '13px', opacity: 0.7 }}>Recommendations, complaints or anything else. We reply by email.</p>
      <input style={box} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <input style={box} placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
      <textarea style={{ ...box, minHeight: '100px' }} placeholder="Your message" value={message} onChange={(e) => setMessage(e.target.value)} />
      <button onClick={send} disabled={busy} style={{ padding: '10px 18px', borderRadius: '8px', border: 'none', background: '#1a73e8', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
        {busy ? 'Sending...' : 'Send'}
      </button>
      {note && <p style={{ marginTop: '10px', fontSize: '13px' }}>{note}</p>}
    </div>
  );
}
