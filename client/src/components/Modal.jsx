import { useEffect } from 'react';

export default function Modal({ title, onClose, children, size = 'md' }) {
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const sizeClass = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={`relative bg-white rounded shadow-2xl w-full ${sizeClass} max-h-[90vh] flex flex-col`} style={{ border: '1px solid #DDDBDA' }}>
        {/* Salesforce-style modal header with blue accent bar */}
        <div
          className="flex items-center justify-between px-6 py-3.5 border-b rounded-t"
          style={{ background: '#032D60', borderColor: '#022049' }}
        >
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="text-blue-300 hover:text-white text-xl leading-none transition-colors ml-4"
          >
            &times;
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );
}
