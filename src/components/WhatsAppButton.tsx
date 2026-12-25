import React from 'react';
import { useCart } from '../context/CartContext';

export const WhatsAppButton: React.FC = () => {
  const { totalItemsCount, isCartOpen } = useCart();
  const hasCartPill = totalItemsCount > 0 && !isCartOpen;
  const message = encodeURIComponent('Hi Mr Bun & Brew, I would like to inquire about an order.');
  const whatsappUrl = `https://wa.me/919476088111?text=${message}`;

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      title="Chat with us on WhatsApp"
      className={`fixed ${
        hasCartPill ? 'bottom-32' : 'bottom-20'
      } left-4 lg:bottom-8 lg:left-8 z-40 flex items-center gap-2 bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold px-3.5 py-3 sm:px-4 sm:py-3 rounded-full shadow-lg shadow-emerald-950/30 hover:scale-105 active:scale-95 transition-all duration-200`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-6 h-6 shrink-0"
        aria-hidden="true"
      >
        <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.344-1.766-.656-3.094-1.344-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406.016.578.016.188 0 .438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.016.547-.109.203-.156.328-.313.516-.156.188-.328.422-.469.563-.156.156-.313.328-.141.641.172.313.781 1.281 1.672 2.078 1.156 1.031 2.125 1.344 2.438 1.5.313.156.5.125.688-.078.188-.203.797-.922 1.016-1.234.219-.313.422-.266.719-.156.297.109 1.875.891 2.188 1.047.313.156.531.234.609.359.078.125.078.734-.172 1.438z" />
      </svg>
      <span className="hidden sm:inline text-sm">WhatsApp</span>
    </a>
  );
};
