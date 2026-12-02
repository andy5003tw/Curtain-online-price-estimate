import Link from 'next/link';
import { Calculator, MessageCircle, Phone } from 'lucide-react';
import { businessEvidence } from '@/data/businessEvidence';
import { buildCalculatorUrl } from '@/lib/seo';
import styles from './MobileContactBar.module.css';

const lineUrl = 'https://line.me/ti/p/fDWxUXkiZb';

export default function MobileContactBar({ areaId }: { areaId?: string }) {
  return (
    <nav className={styles.bar} aria-label="快速聯絡" data-contact-location="mobile_bar">
      <a href={'tel:' + businessEvidence.companyEntity.telephone}>
        <Phone size={18} aria-hidden="true" />
        電話
      </a>
      <a href={lineUrl} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={18} aria-hidden="true" />
        LINE
      </a>
      {areaId && (
        <Link href={buildCalculatorUrl(undefined, areaId)}>
          <Calculator size={18} aria-hidden="true" />
          線上估價
        </Link>
      )}
    </nav>
  );
}
