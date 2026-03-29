import { useState } from "react";
import type { MenuItem, ModifierGroup, SelectedModifier } from "@/lib/types";
import { useCart } from "@/hooks/useCart";
import { ModifierSelector } from "./ModifierSelector";
import { Button } from "@/components/ui/button";
import { Plus, Minus, Ban, Clock, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "@/hooks/use-toast";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

function resolveImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return url;
  return `${SUPABASE_URL}/storage/v1/object/public/menu-images/${url}`;
}

const BADGE_STYLES: Record<string, string> = {
  "Хит": "bg-red-500/15 text-red-700 border-red-500/30",
  "Новинка": "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  "Острое": "bg-orange-500/15 text-orange-700 border-orange-500/30",
  "Веган": "bg-green-500/15 text-green-700 border-green-500/30",
  "Сезонное": "bg-amber-500/15 text-amber-700 border-amber-500/30",
};

interface Props {
  item: MenuItem;
  modifierGroups: ModifierGroup[];
  unavailable?: boolean;
}

export function MenuItemCard({ item, modifierGroups: rawModifierGroups, unavailable = false }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<Record<string, SelectedModifier[]>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Filter out modifier groups with no options — they shouldn't affect behavior
  const modifierGroups = rawModifierGroups.filter((g) => g.options.length > 0);
  const addItem = useCart((s) => s.addItem);
  const updateQuantity = useCart((s) => s.updateQuantity);
  const cartItems = useCart((s) => s.items);

  // Cart items for this menu item
  const cartItemsForThis = cartItems.filter((ci) => ci.menuItem.id === item.id);
  const itemCountInCart = cartItemsForThis.reduce((sum, ci) => sum + ci.quantity, 0);

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (cartItemsForThis.length === 0) return;
    // Decrement the last added variant
    const last = cartItemsForThis[cartItemsForThis.length - 1];
    updateQuantity(last.id, last.quantity - 1);
  };

  const hasModifiers = modifierGroups.length > 0;

  // Initialize selected with default radio values
  const initDefaults = () => {
    const defaults: Record<string, SelectedModifier[]> = {};
    for (const group of modifierGroups) {
      if (group.type === "radio") {
        const defaultOpt = group.options.find((o) => o.is_default) || group.options[0];
        if (defaultOpt) {
          defaults[group.id] = [{
            groupName: group.name,
            optionName: defaultOpt.name,
            priceAdjustment: defaultOpt.price_adjustment,
          }];
        }
      }
    }
    return defaults;
  };

  const toggleExpanded = () => {
    if (!expanded) {
      setSelected(initDefaults());
    }
    setExpanded(!expanded);
  };

  const getPrice = () => {
    let price = item.price;
    for (const mods of Object.values(selected)) {
      for (const m of mods) {
        const group = modifierGroups.find((g) =>
          g.options.some((o) => o.name === m.optionName && o.group_id === g.id)
        );
        if (group?.type === "radio") {
          price = m.priceAdjustment;
        } else {
          price += m.priceAdjustment;
        }
      }
    }
    return price;
  };

  const showAddedToast = () => {
    toast({
      description: `${item.name} добавлен в корзину ✓`,
      duration: 2000,
    });
  };

  const handleAdd = () => {
    if (unavailable) return;
    addItem(item, Object.values(selected).flat(), hasModifiers ? 0 : item.price);
    showAddedToast();
    setSelected({});
    setExpanded(false);
  };

  const handleAddSimple = () => {
    if (unavailable) return;
    if (hasModifiers) {
      const defaultMods: SelectedModifier[] = [];
      let basePrice = item.price;
      for (const group of modifierGroups) {
        const defaultOpt = group.options.find((o) => o.is_default) || group.options[0];
        if (defaultOpt) {
          if (group.type === "radio") {
            basePrice = defaultOpt.price_adjustment || item.price;
            defaultMods.push({
              groupName: group.name,
              optionName: defaultOpt.name,
              priceAdjustment: 0,
            });
          }
        }
      }
      addItem(item, defaultMods, basePrice);
    } else {
      addItem(item, [], item.price);
    }
    showAddedToast();
  };

  // Show total price for all cart items of this product (price × quantity, summed across variants)
  const cartTotalForThis = cartItemsForThis.reduce((sum, ci) => sum + ci.totalPrice * ci.quantity, 0);
  const finalPrice = expanded ? getPrice() : (cartTotalForThis > 0 ? cartTotalForThis : item.price);

  // Global stop
  if (item.is_stopped) {
    return (
      <div className="flex items-center justify-between py-3 px-1 opacity-40">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground text-sm leading-snug">{item.name}</p>
          {item.weight && (
            <p className="text-xs text-muted-foreground mt-0.5">{item.weight}</p>
          )}
        </div>
        <div className="flex items-center gap-1 text-muted-foreground text-xs ml-3 shrink-0">
          <Ban className="w-3.5 h-3.5" />
          <span>Нет</span>
        </div>
      </div>
    );
  }

  // Per-location unavailable
  if (unavailable) {
    return (
      <div className="rounded-2xl bg-card border border-border/40 shadow-sm opacity-50">
        <div className="flex items-center gap-3 px-4 py-3">
          {item.image_url ? (
            <img
              src={resolveImageUrl(item.image_url)!}
              alt={item.name}
              width={56}
              height={56}
              className="w-14 h-14 rounded-xl object-cover shrink-0 grayscale"
              loading="lazy"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl shrink-0 bg-muted flex items-center justify-center border border-border/60">
              <span className="text-2xl">🍽️</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-bold text-foreground text-[15px] leading-snug">{item.name}</p>
            <div className="flex items-center gap-2 mt-0.5">
              {item.weight && <span className="text-xs text-muted-foreground">{item.weight}</span>}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs shrink-0">
            <Clock className="w-3.5 h-3.5" />
            <span>Временно нет</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      layout
      className="rounded-2xl bg-card border border-border/40 shadow-sm overflow-hidden"
    >
      {/* Main row */}
      <div
        className="flex items-center gap-3 px-4 py-3 active:bg-muted/40 transition-colors cursor-pointer"
        onClick={() => hasModifiers && toggleExpanded()}
      >
        {item.image_url ? (
          <img
            src={resolveImageUrl(item.image_url)!}
            alt={item.name}
            width={56}
            height={56}
            className="w-14 h-14 rounded-xl object-cover shrink-0 cursor-zoom-in"
            loading="lazy"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(true);
            }}
          />
        ) : (
          <div
            className="w-14 h-14 rounded-xl shrink-0 bg-muted flex items-center justify-center border border-border/60 cursor-zoom-in"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-2xl">🍽️</span>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-bold text-foreground text-[15px] leading-snug">{item.name}</p>
            {(item as any).badges?.map((badge: string) => (
              <span key={badge} className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${BADGE_STYLES[badge] || "bg-muted text-muted-foreground border-border"}`}>
                {badge}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {item.weight && <span className="text-xs text-muted-foreground">{item.weight}</span>}
            {item.description && <span className="text-xs text-muted-foreground truncate">{item.description}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-extrabold text-foreground text-base tabular-nums">
            {Number(finalPrice)}&nbsp;₽
          </span>

          {itemCountInCart > 0 ? (
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleDecrement}
                className="w-8 h-8 rounded-full bg-muted text-foreground flex items-center justify-center active:scale-90 transition-transform"
              >
                <Minus className="w-4 h-4" strokeWidth={2.5} />
              </button>
              <span className="text-sm font-bold text-foreground w-5 text-center tabular-nums">
                {itemCountInCart}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  hasModifiers ? toggleExpanded() : handleAddSimple();
                }}
                className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center active:scale-90 transition-transform"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </div>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                hasModifiers ? toggleExpanded() : handleAddSimple();
              }}
              className={`w-9 h-9 rounded-full flex items-center justify-center shadow-md active:scale-90 transition-all ${
                expanded
                  ? "bg-muted text-muted-foreground rotate-45"
                  : "bg-primary text-primary-foreground"
              }`}
            >
              <Plus className="w-5 h-5 transition-transform" strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      {/* Modifiers panel */}
      <AnimatePresence>
        {expanded && hasModifiers && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1 space-y-3 border-t border-border/40">
              {modifierGroups.map((group) => (
                <ModifierSelector
                  key={group.id}
                  group={group}
                  selected={selected[group.id] || []}
                  onChange={(mods) => setSelected((s) => ({ ...s, [group.id]: mods }))}
                  basePrice={item.price}
                />
              ))}
              <Button
                className="w-full rounded-full font-bold text-base py-5"
                onClick={handleAdd}
              >
                Добавить — {Number(getPrice())} ₽
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Lightbox modal */}
      <AnimatePresence>
        {lightboxOpen && item.image_url && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              onClick={() => setLightboxOpen(false)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm text-white flex items-center justify-center hover:bg-white/20 transition-colors z-10"
              aria-label="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.2 }}
              src={resolveImageUrl(item.image_url)!}
              alt={item.name}
              className="max-w-[800px] w-[90vw] max-h-[85vh] object-contain rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
