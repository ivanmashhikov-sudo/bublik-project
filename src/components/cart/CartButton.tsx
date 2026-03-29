import { useCart } from "@/hooks/useCart";
import { ShoppingCart } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  onClick: () => void;
}

export function CartButton({ onClick }: Props) {
  const count = useCart((s) => s.totalCount());
  const amount = useCart((s) => s.totalAmount());

  if (count === 0) return null;

  return (
    <AnimatePresence>
      <motion.button
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        onClick={onClick}
        className="fixed bottom-4 left-4 right-4 z-40 bg-primary text-primary-foreground rounded-2xl px-5 py-3.5 flex items-center justify-between shadow-lg active:scale-[0.98] transition-transform"
      >
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-5 h-5" />
          <span className="font-bold">Корзина</span>
          <span className="bg-primary-foreground/20 text-primary-foreground text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
            {count}
          </span>
        </div>
        <span className="font-bold text-lg">{amount} ₽</span>
      </motion.button>
    </AnimatePresence>
  );
}
