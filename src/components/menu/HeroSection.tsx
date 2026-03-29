import { motion } from "framer-motion";
import { ChevronDown, MapPin, Clock, Phone } from "lucide-react";

function useOpenStatus() {
  const now = new Date();
  const hour = now.getHours();
  const isOpen = hour >= 8 && hour < 18;
  return { isOpen, label: isOpen ? "Открыто до 18:00" : "Закрыто · откроемся в 8:00" };
}

export function HeroSection() {
  const { isOpen, label } = useOpenStatus();

  const scrollToMenu = () => {
    document.getElementById("menu-section")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="relative flex flex-col items-center justify-center min-h-screen px-6 overflow-hidden">
      {/* Background logo */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <img
          src="/images/logo.jpg"
          alt=""
          width={800}
          height={800}
          className="w-[120%] max-w-none opacity-[0.06] blur-md object-cover"
          loading="eager"
          fetchPriority="high"
        />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center">
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="w-36 h-36 rounded-full overflow-hidden shadow-2xl border-4 border-primary/20 mb-5"
        >
          <img
            src="/images/logo.jpg"
            alt="Бублик"
            width={144}
            height={144}
            className="w-full h-full object-cover"
            loading="eager"
            fetchPriority="high"
          />
        </motion.div>

        <motion.h1
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.4 }}
          className="text-5xl font-bold text-foreground tracking-tight"
        >
          Бублик
        </motion.h1>

        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.4 }}
          className="text-lg text-muted-foreground mt-1"
        >
          Кафе-пекарня
        </motion.p>

        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="text-muted-foreground mt-3 text-center text-sm max-w-sm leading-relaxed"
        >
          У нас демократично, доступно, по-домашнему уютно и очень вкусно. Готовим для вас с душой: разнообразные завтраки, сытные обеды и ужины; выпечку и десерты, ради которых хочется вернуться снова; ароматный кофе.
        </motion.p>

        {/* Open/Closed indicator */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.4 }}
          className="flex items-center gap-2 mt-4"
        >
          <span className={`w-2.5 h-2.5 rounded-full ${isOpen ? 'bg-green-500' : 'bg-destructive'} animate-pulse`} />
          <span className="text-sm text-muted-foreground flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {label}
          </span>
        </motion.div>

        {/* Addresses with phones */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.4 }}
          className="flex flex-col gap-2 mt-4 text-sm"
        >
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="w-4 h-4 text-primary shrink-0" />
            <span>Свято-Троицкий бульвар, 1</span>
            <a href="tel:+79092091791" className="text-primary ml-1">
              <Phone className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="w-4 h-4 text-primary shrink-0" />
            <span>50-летия Белгородской обл., 10</span>
            <a href="tel:+79205878585" className="text-primary ml-1">
              <Phone className="w-3.5 h-3.5" />
            </a>
          </div>
        </motion.div>

        {/* Social links */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.4 }}
          className="flex items-center gap-4 mt-3"
        >
          <a href="https://t.me/Bublik_belgorod" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors text-xs underline underline-offset-2">
            Telegram
          </a>
          <a href="https://www.instagram.com/bublik_belgorod" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors text-xs underline underline-offset-2">
            Instagram
          </a>
        </motion.div>

        {/* CTA button */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.4 }}
          className="mt-6 w-full max-w-xs"
        >
          <button
            onClick={scrollToMenu}
            className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground font-bold py-3.5 px-6 rounded-full shadow-lg active:scale-95 transition-transform text-base"
          >
            Смотреть меню
          </button>
          <p className="text-center text-xs text-muted-foreground mt-2">
            Или сделайте заказ, не выходя из дома! 😉
          </p>
        </motion.div>

        <motion.div
          animate={{ y: [0, 10, 0] }}
          transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
          className="mt-6 text-muted-foreground/40"
        >
          <ChevronDown className="w-7 h-7" />
        </motion.div>
      </div>
    </section>
  );
}
