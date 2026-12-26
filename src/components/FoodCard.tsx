import React from 'react';
import { Plus, Star, Flame, Sliders, ShoppingBag } from 'lucide-react';
import { Product } from '../types';
import { useCart } from '../context/CartContext';

interface FoodCardProps {
  product: Product;
  onCustomize: (product: Product) => void;
  variant?: 'default' | 'mobileScroller' | 'mobileCompact';
}

export const FoodCard: React.FC<FoodCardProps> = ({
  product,
  onCustomize,
  variant = 'default',
}) => {
  const { addToCart, items } = useCart();

  // Check if item has customizable options (sizes, crusts, cheese burst)
  const isCustomizable = !!(
    product.options?.size?.length ||
    product.options?.crustOrBun?.length ||
    product.options?.addCheeseBurst
  );

  // Check how many of this product are in cart
  const cartQuantity = items
    .filter((i) => i.product.id === product.id)
    .reduce((acc, curr) => acc + curr.quantity, 0);

  const handleAdd = () => {
    if (isCustomizable) {
      onCustomize(product);
    } else {
      addToCart(product);
    }
  };

  const discountPercent = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;

  const vegMark = (
    <div className="bg-white/95 backdrop-blur-sm p-0.5 sm:p-1 rounded shadow-xs border border-slate-200">
      <div
        className={`w-3 h-3 sm:w-3.5 sm:h-3.5 border-2 flex items-center justify-center ${
          product.isVeg ? 'border-emerald-600' : 'border-red-600'
        }`}
      >
        <div
          className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
            product.isVeg ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        />
      </div>
    </div>
  );

  if (variant === 'mobileScroller') {
    return (
      <div className="w-[162px] shrink-0 snap-start bg-white rounded-2xl overflow-hidden border border-amber-100/90 shadow-xs flex flex-col justify-between">
        <div className="relative h-24 w-full overflow-hidden bg-amber-50">
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute top-1.5 left-1.5">{vegMark}</div>
          {(discountPercent > 0 || product.isPopular) && (
            <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-0.5">
              {discountPercent > 0 ? (
                <span className="bg-emerald-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full shadow-xs">
                  {discountPercent}% OFF
                </span>
              ) : (
                <span className="bg-gradient-to-r from-amber-500 to-red-500 text-white text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full shadow-xs">
                  Best
                </span>
              )}
            </div>
          )}
          {cartQuantity > 0 && (
            <div className="absolute bottom-1.5 right-1.5 bg-amber-500 text-white px-2 py-0.5 rounded-full shadow-sm flex items-center gap-0.5 text-[10px] font-extrabold">
              <ShoppingBag className="w-2.5 h-2.5" />
              <span>{cartQuantity}</span>
            </div>
          )}
        </div>

        <div className="p-2.5 flex-1 flex flex-col justify-between min-w-0">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] mb-0.5">
              <span className="inline-flex items-center gap-0.5 text-amber-700 font-bold">
                <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                {product.rating.toFixed(1)}
              </span>
              {isCustomizable && (
                <span className="text-[9px] font-semibold text-amber-700 truncate">
                  Custom
                </span>
              )}
            </div>
            <h3
              title={product.name}
              className="text-xs font-extrabold text-slate-900 line-clamp-1"
            >
              {product.name}
            </h3>
          </div>

          <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
            <div className="min-w-0">
              <span className="text-xs font-black text-amber-950">₹{product.price}</span>
              {product.originalPrice && (
                <span className="text-[10px] text-slate-400 line-through ml-1">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleAdd}
              className={`inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition active:scale-95 shrink-0 ${
                cartQuantity > 0
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-amber-500 hover:bg-amber-600 text-white'
              }`}
            >
              {cartQuantity > 0 ? (
                <span>{cartQuantity} +</span>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'mobileCompact') {
    return (
      <div className="bg-white rounded-2xl p-2.5 border border-amber-100/90 shadow-xs flex items-center gap-3 min-w-0">
        <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-amber-50 shrink-0">
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute top-1 left-1">{vegMark}</div>
          {discountPercent > 0 && (
            <span className="absolute bottom-1 left-1 bg-emerald-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow-xs">
              {discountPercent}% OFF
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] mb-0.5 flex-wrap">
              <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold">
                <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                {product.rating.toFixed(1)}
              </span>
              {product.isPopular && (
                <span className="bg-amber-100 text-amber-900 font-bold px-1.5 py-0.5 rounded">
                  Bestseller
                </span>
              )}
              {isCustomizable && (
                <span className="text-amber-700 font-semibold flex items-center gap-0.5">
                  <Sliders className="w-2.5 h-2.5" />
                  Custom
                </span>
              )}
            </div>
            <h3
              title={product.name}
              className="text-sm font-extrabold text-slate-900 truncate"
            >
              {product.name}
            </h3>
            <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
              {product.description}
            </p>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-black text-amber-950">₹{product.price}</span>
              {product.originalPrice && (
                <span className="text-[11px] text-slate-400 line-through">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleAdd}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition active:scale-95 shrink-0 ${
                cartQuantity > 0
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-amber-500 hover:bg-amber-600 text-white'
              }`}
            >
              {cartQuantity > 0 ? (
                <>
                  <span>Added ({cartQuantity})</span>
                  <Plus className="w-3 h-3" />
                </>
              ) : isCustomizable ? (
                <>
                  <Sliders className="w-3 h-3" />
                  <span>Add</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group bg-white rounded-3xl overflow-hidden border border-amber-100/80 shadow-sm hover:shadow-xl hover:border-amber-300 transition-all duration-300 flex flex-col justify-between">
      
      {/* Image & Tags Container */}
      <div className="relative aspect-[4/3] overflow-hidden bg-amber-50">
        <img
          src={product.image}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />

        {/* Veg / Non-Veg Indicator */}
        <div className="absolute top-3 left-3">{vegMark}</div>

        {/* Badges: Bestseller / New / Discount */}
        <div className="absolute top-3 right-3 flex flex-col items-end gap-1">
          {product.isPopular && (
            <span className="bg-gradient-to-r from-amber-500 to-red-500 text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full shadow-sm">
              Bestseller
            </span>
          )}
          {discountPercent > 0 && (
            <span className="bg-emerald-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-sm">
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {/* Spicy indicator if applicable */}
        {product.spicyLevel && product.spicyLevel > 0 && (
          <div className="absolute bottom-2 left-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full flex items-center gap-0.5 text-[10px] text-white">
            <Flame className="w-3 h-3 text-red-500 fill-red-500" />
            <span className="font-bold">
              {product.spicyLevel === 3 ? 'Extra Hot' : product.spicyLevel === 2 ? 'Spicy' : 'Mild'}
            </span>
          </div>
        )}

        {/* In-Cart Count Badge on Card */}
        {cartQuantity > 0 && (
          <div className="absolute bottom-2 right-3 bg-amber-500 text-white px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1 text-[11px] font-extrabold border border-amber-300/60">
            <ShoppingBag className="w-3 h-3" />
            <span>{cartQuantity}</span>
          </div>
        )}
      </div>

      {/* Content Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between min-w-0">
        <div className="min-w-0">
          {/* Rating & Tag info */}
          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
            <div className="flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-bold shrink-0">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{product.rating.toFixed(1)}</span>
              <span className="text-slate-400 font-normal">({product.reviewsCount})</span>
            </div>
            {product.tags && product.tags[0] && (
              <span className="text-[11px] font-semibold text-amber-900 bg-amber-100/60 px-2 py-0.5 rounded truncate">
                {product.tags[0]}
              </span>
            )}
          </div>

          {/* Product Name */}
          <h3
            title={product.name}
            className="text-base sm:text-lg font-bold text-slate-900 truncate group-hover:text-amber-700 transition"
          >
            {product.name}
          </h3>

          {/* Description */}
          <p className="text-xs text-slate-500 line-clamp-2 min-h-[2.25rem] mt-1.5 leading-relaxed">
            {product.description}
          </p>
        </div>

        {/* Pricing & Add to Cart button */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-extrabold text-amber-950">
                ₹{product.price}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-slate-400 line-through">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>
            {isCustomizable && (
              <p className="text-[10px] font-medium text-amber-700 flex items-center gap-0.5">
                <Sliders className="w-2.5 h-2.5" />
                <span>Customizable</span>
              </p>
            )}
          </div>

          <button
            onClick={handleAdd}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95 ${
              cartQuantity > 0
                ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                : 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20'
            }`}
          >
            {cartQuantity > 0 ? (
              <>
                <span>Added ({cartQuantity})</span>
                <Plus className="w-3.5 h-3.5" />
              </>
            ) : isCustomizable ? (
              <>
                <Sliders className="w-3.5 h-3.5" />
                <span>Add / Customize</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>

      </div>

    </div>
  );
};
