import React from 'react';
import { useSchool } from '../context/SchoolContext';
import { normalizePhone } from '../utils/schoolRules';
import { resolveAssetUrl } from '../utils/assetUrl';

export const WhatsAppFab: React.FC = () => {
  const { db, language, t } = useSchool();
  const digits = normalizePhone(db.settings.whatsappNumber || '0302-3456782');
  const intlNumber = digits.startsWith('92')
    ? digits
    : digits.startsWith('0')
    ? `92${digits.slice(1)}`
    : `92${digits}`;

  const prefill = encodeURIComponent(
    'Assalam-o-Alaikum, I would like to contact Government Girls High School, Okhli Mohla.'
  );
  const href = `https://wa.me/${intlNumber}?text=${prefill}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.whatsappTooltip}
      title={t.whatsappTooltip}
      className={`whatsapp-fab fixed bottom-5 z-50 group flex items-center gap-2 rounded-full transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-500 ${
        language === 'ur' ? 'left-5' : 'right-5'
      }`}
    >
      <span className="hidden sm:inline-block opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-lg bg-[#0d1f14] text-white text-xs font-medium shadow-lg whitespace-nowrap">
        {t.whatsappTooltip}
      </span>
      <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full drop-shadow-[0_6px_14px_rgba(22,163,74,0.45)] flex items-center justify-center">
        <img
          src={resolveAssetUrl('/assets/whatsapp-icon.png')}
          alt="WhatsApp contact button"
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
        />
      </span>
    </a>
  );
};
