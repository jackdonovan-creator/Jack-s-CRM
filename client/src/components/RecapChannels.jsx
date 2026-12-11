import { useEffect, useState } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

/** Shows where a rep can send recaps from outside the app, and links their mobile number. */
export default function RecapChannels() {
  const { currentUser } = useUser();
  const [channels, setChannels] = useState(null);
  const [phone, setPhone] = useState('');
  const [savedPhone, setSavedPhone] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { api.getRecapChannels().then(setChannels).catch(() => setChannels({})); }, []);
  useEffect(() => {
    setPhone(currentUser?.phone || '');
    setSavedPhone(currentUser?.phone || '');
  }, [currentUser?.id, currentUser?.phone]);

  const savePhone = async () => {
    setMsg('');
    try {
      const u = await api.updateUser(currentUser.id, { phone });
      setSavedPhone(u.phone || '');
      setMsg('Saved.');
    } catch (e) {
      setMsg(e.message);
    }
  };

  if (!channels) return null;

  return (
    <div className="bg-white rounded-xl border p-4 space-y-4" style={{ borderColor: '#DDDBDA' }}>
      <h3 className="text-sm font-bold text-[#032D60]">Send a recap from anywhere</h3>

      {channels.ai_configured === false && (
        <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2">AI is not set up on the server yet (ANTHROPIC_API_KEY), so recaps can be saved but not drafted.</p>
      )}

      <div className="flex gap-3">
        <span className="text-lg">🎙️</span>
        <div className="text-sm text-gray-700">
          <p className="font-semibold">Talk</p>
          <p className="text-xs text-gray-500">Open Recap My Day and tap the mic. Works hands-free from the car once you're parked.</p>
        </div>
      </div>

      <div className="flex gap-3">
        <span className="text-lg">✉️</span>
        <div className="text-sm text-gray-700 min-w-0">
          <p className="font-semibold">Email or forward</p>
          {channels.email ? (
            <p className="text-xs text-gray-500">
              Send or forward to <a className="font-mono text-[#0176D3] break-all" href={`mailto:${channels.email}?subject=Recap`}>{channels.email}</a> from {currentUser?.email ? <span className="font-mono">{currentUser.email}</span> : 'the email on your CRM profile'}.
              Forwarded threads with buyers work too.
            </p>
          ) : (
            <p className="text-xs text-gray-400">Not set up yet. An admin needs to point a Mailgun route for recap@ at this app.</p>
          )}
        </div>
      </div>

      <div className="flex gap-3">
        <span className="text-lg">💬</span>
        <div className="text-sm text-gray-700 flex-1 min-w-0">
          <p className="font-semibold">Text</p>
          {channels.sms ? (
            <p className="text-xs text-gray-500">Text your recap to <a className="font-mono text-[#0176D3]" href={`sms:${channels.sms}`}>{channels.sms}</a> from your linked mobile number.</p>
          ) : (
            <p className="text-xs text-gray-400">Not set up yet. Texting needs a Twilio number. You can link your mobile now so it's ready.</p>
          )}
          <div className="flex items-center gap-2 mt-2">
            <input
              type="tel"
              className="flex-1 min-w-0 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-400"
              placeholder="Your mobile, e.g. (312) 555-0100"
              value={phone}
              onChange={e => { setPhone(e.target.value); setMsg(''); }}
            />
            <button
              onClick={savePhone}
              disabled={phone === savedPhone}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg text-white disabled:opacity-40"
              style={{ background: '#0176D3' }}
            >
              Save
            </button>
          </div>
          {msg && <p className="text-xs mt-1 text-gray-500">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
