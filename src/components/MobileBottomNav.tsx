import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { UtensilsCrossed, PartyPopper, ShoppingBag, ArrowRight, Store } from 'lucide-react';
import { useCart } from '../context/CartContext';

export const MobileBottomNav: React.FC = () => {
  const { totalItemsCount, subtotal, isCartOpen, setIsCartOpen } = useCart();
  const location = useLocation();

  const navItemClass = (paths: string[]) => {
    const isActive = paths.includes(location.pathname);
    return `flex flex-col items-center justify-center flex-1 py-1 px-1 transition-all select-none ${
      isActive 
        ? 'text-amber-700 font-bold scale-105' 
        : 'text-slate-500 hover:text-amber-600 font-medium'
    }`;
  };

  return (
    <nav 
      aria-label="Mobile Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-amber-200/80 shadow-[0_-4px_25px_rgba(0,0,0,0.08)] px-2 py-1 flex items-center justify-between safe-area-inset-bottom"
    >
      {/* Mobile Bottom Cart Tooltip Pill (click to open Cart dialog) */}
      {totalItemsCount > 0 && !isCartOpen && (
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label={`Open cart with ${totalItemsCount} items`}
          className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 z-[45] max-w-[calc(100vw-1.5rem)] flex items-center gap-2 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 hover:from-amber-700 hover:to-orange-600 text-white px-3.5 sm:px-4 py-2 rounded-full shadow-xl shadow-amber-900/25 border border-amber-300/70 text-xs font-extrabold whitespace-nowrap active:scale-95 transition-all animate-in fade-in slide-in-from-bottom-2"
        >
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-amber-700 font-black text-[11px] shadow-xs shrink-0">
            {totalItemsCount}
          </span>
          <span className="truncate">
            {totalItemsCount === 1 ? '1 Item' : `${totalItemsCount} Items`} • ₹{subtotal}
          </span>
          <span className="inline-flex items-center gap-0.5 text-amber-100 border-l border-white/30 pl-2 shrink-0">
            <span>View Cart</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-amber-500 rotate-45 border-r border-b border-amber-300/70"
          />
        </button>
      )}
      {/* 1. Menu (Main Home Page) */}
      <NavLink to="/" className={() => navItemClass(['/', '/menu'])}>
        <div className="relative">
          <UtensilsCrossed className="w-5 h-5 mb-0.5" />
          {(location.pathname === '/' || location.pathname === '/menu') && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-amber-600 rounded-full" />
          )}
        </div>
        <span className="text-[10px] leading-tight tracking-tight">Menu</span>
      </NavLink>

      {/* 2. Mart & Essentials */}
      <NavLink to="/mart" className={() => navItemClass(['/mart'])}>
        <div className="relative">
          <Store className="w-5 h-5 mb-0.5" />
          {location.pathname === '/mart' && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-amber-600 rounded-full" />
          )}
        </div>
        <span className="text-[10px] leading-tight tracking-tight">Mart</span>
      </NavLink>

      {/* 3. Bulk & Parties */}
      <NavLink to="/parties" className={() => navItemClass(['/parties'])}>
        <div className="relative">
          <div className="relative">
            <PartyPopper className="w-5 h-5 mb-0.5 text-red-500" />
            <span className="absolute -top-1 -right-2 bg-red-600 text-white text-[8px] font-black px-1 rounded-full uppercase">
              20%
            </span>
          </div>
          {location.pathname === '/parties' && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-red-600 rounded-full" />
          )}
        </div>
        <span className="text-[10px] leading-tight tracking-tight text-red-600 font-bold">Parties</span>
      </NavLink>


      {/* 5. Cart Drawer Trigger */}
      <button 
        onClick={() => setIsCartOpen(true)}
        className="flex flex-col items-center justify-center flex-1 py-1 px-1 text-slate-700 hover:text-amber-600 transition-all select-none group"
        aria-label="View Cart"
      >
        <div className="relative">
          <div className="w-8 h-8 rounded-xl bg-amber-500 group-hover:bg-amber-600 text-white flex items-center justify-center shadow-md shadow-amber-500/30 transition transform active:scale-95">
            <ShoppingBag className="w-4 h-4" />
          </div>
          {totalItemsCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-600 text-white font-extrabold text-[10px] w-4 h-4 rounded-full flex items-center justify-center shadow animate-bounce">
              {totalItemsCount}
            </span>
          )}
        </div>
        <span className="text-[10px] leading-tight tracking-tight font-bold text-amber-900 mt-0.5">
          {totalItemsCount > 0 ? `Cart (${totalItemsCount})` : 'Cart'}
        </span>
      </button>
    </nav>
  );
};
export default MobileBottomNav;
