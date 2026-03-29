import { useState } from "react";
import { Phone, MapPin, ChevronDown, X } from "lucide-react";
import { useDeliveryMode } from "@/hooks/useDeliveryMode";
import { useLocations } from "@/hooks/useLocations";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const LOCATION_PHONES: Record<string, string> = {
  "Троицкий": "+7 (909) 209-17-91",
  "50-летия": "+7 (920) 587-85-88",
};

interface Props {
  onChangeMode?: () => void;
}

export function Header({ onChangeMode }: Props) {
  const { mode, selectedLocationId, isChosen } = useDeliveryMode();
  const { data: locations = [] } = useLocations();
  const [phoneOpen, setPhoneOpen] = useState(false);

  const selectedLoc = locations.find((l) => l.id === selectedLocationId);
  const modeLabel = mode === "pickup" && selectedLoc
    ? `Самовывоз · ${selectedLoc.short_name}`
    : mode === "pickup"
      ? "Самовывоз"
      : "Доставка";

  return (
    <>
      <header className="sticky top-0 z-30 bg-card/90 backdrop-blur-md border-b border-border px-4 py-2.5 flex items-center gap-3 shadow-sm">
        <img src="/images/logo.jpg" alt="Бублик" className="w-9 h-9 rounded-full object-cover" />
        <div className="flex-1 min-w-0">
          <p className="text-base font-bold text-foreground leading-tight">Бублик</p>
          {isChosen && (
            <button
              onClick={onChangeMode}
              className="flex items-center gap-1 text-[11px] text-primary font-medium"
            >
              <MapPin className="w-3 h-3" />
              {modeLabel}
              <ChevronDown className="w-3 h-3" />
            </button>
          )}
          {!isChosen && (
            <button
              onClick={onChangeMode}
              className="flex items-center gap-1 text-[11px] text-primary font-medium"
            >
              <MapPin className="w-3 h-3" />
              Выбрать способ получения
              <ChevronDown className="w-3 h-3" />
            </button>
          )}
        </div>
        <button
          onClick={() => setPhoneOpen(true)}
          className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-foreground active:scale-90 transition-transform"
          aria-label="Позвонить"
        >
          <Phone className="w-4 h-4" />
        </button>
      </header>

      <Dialog open={phoneOpen} onOpenChange={setPhoneOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-center">Позвонить</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {locations.map((loc) => {
              const phone = LOCATION_PHONES[loc.name] || "";
              if (!phone) return null;
              return (
                <a
                  key={loc.id}
                  href={`tel:${phone.replace(/\D/g, "")}`}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted/50 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <Phone className="w-4.5 h-4.5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{loc.address}</p>
                    <p className="text-sm text-primary font-bold">{phone}</p>
                  </div>
                </a>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
