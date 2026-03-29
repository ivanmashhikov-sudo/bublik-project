import { create } from "zustand";

export type DeliveryMode = "delivery" | "pickup";

interface DeliveryModeStore {
  mode: DeliveryMode;
  selectedLocationId: string | null; // for pickup
  isChosen: boolean; // has user made initial choice?
  setMode: (mode: DeliveryMode, locationId?: string | null) => void;
  reset: () => void;
}

export const useDeliveryMode = create<DeliveryModeStore>((set) => ({
  mode: "delivery",
  selectedLocationId: null,
  isChosen: false,
  setMode: (mode, locationId = null) =>
    set({ mode, selectedLocationId: locationId, isChosen: true }),
  reset: () => set({ mode: "delivery", selectedLocationId: null, isChosen: false }),
}));
