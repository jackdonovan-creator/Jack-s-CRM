import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * VoiceDictateButton — microphone button that appends speech-to-text into a textarea/input.
 *
 * Props:
 *   onTranscript(text)  — called with each final transcript chunk
 *   disabled            — disables the button
 *   className           — extra classes on the outer button
 *   size                — 'sm' (icon button, default) or 'lg' (big round "tap to talk" button)
 *   autoStart           — start listening as soon as it mounts
 *   onListeningChange(bool)
 */
export default function VoiceDictateButton({ onTranscript, disabled, className = '', size = 'sm', autoStart = false, onListeningChange }) {
  const [listening, setListening] = useState(false);
  const [supported] = useState(() =>
    typeof window !== 'undefined' &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
  const recognitionRef = useRef(null);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const toggle = useCallback(() => {
    if (listening) {
      stop();
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SR();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const text = e.results[i][0].transcript.trim();
          if (text) onTranscript(text);
        }
      }
    };

    recognition.onerror = (e) => {
      if (e.error !== 'aborted') console.warn('Speech recognition error:', e.error);
      stop();
    };

    recognition.onend = () => {
      // Only auto-clear if we didn't manually stop
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  }, [listening, onTranscript, stop]);

  useEffect(() => { onListeningChange?.(listening); }, [listening, onListeningChange]);

  // Auto-start once (e.g. Recap My Day opened from the car). Browsers may block this
  // without a tap; the rep can still tap the button.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStart && supported && !autoStarted.current) {
      autoStarted.current = true;
      try { toggle(); } catch { /* needs a user gesture on some browsers */ }
    }
  }, [autoStart, supported, toggle]);

  // Stop the mic if the component goes away mid-dictation.
  useEffect(() => () => { recognitionRef.current?.stop(); }, []);

  if (!supported) {
    if (size !== 'lg') return null;
    return (
      <p className="text-xs text-gray-500 text-center">
        Tip: tap the microphone on your phone's keyboard to dictate.
      </p>
    );
  }

  if (size === 'lg') {
    return (
      <div className={`flex flex-col items-center gap-2 ${className}`}>
        <button
          type="button"
          onClick={toggle}
          disabled={disabled}
          aria-pressed={listening}
          aria-label={listening ? 'Stop dictation' : 'Start dictation'}
          className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-colors disabled:opacity-40 ${
            listening ? 'bg-red-600 text-white animate-pulse' : 'bg-[#0176D3] text-white hover:bg-[#0B5CAB]'
          }`}
        >
          {listening ? (
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-8 h-8"><rect x="5" y="5" width="10" height="10" rx="2" /></svg>
          ) : (
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-9 h-9">
              <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
              <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
            </svg>
          )}
        </button>
        <span className={`text-xs font-semibold ${listening ? 'text-red-600' : 'text-gray-500'}`}>
          {listening ? 'Listening… tap to stop' : 'Tap to talk'}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      title={listening ? 'Stop dictation' : 'Dictate with microphone'}
      className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${
        listening
          ? 'bg-red-50 border-red-300 text-red-600 hover:bg-red-100 animate-pulse'
          : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50 hover:text-gray-700'
      } disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    >
      {listening ? (
        // Stop/recording icon
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
          <circle cx="10" cy="10" r="5" />
        </svg>
      ) : (
        // Microphone icon
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
          <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
          <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
        </svg>
      )}
    </button>
  );
}
