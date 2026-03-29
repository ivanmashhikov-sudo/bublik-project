import { create } from "zustand";

interface AdminLocationFilterStore {
  selectedLocationId: string | null; // null = "Все точки"
  setSelectedLocationId: (id: string | null) => void;
}

export const useAdminLocationFilter = create<AdminLocationFilterStore>((set) => ({
  selectedLocationId: null,
  setSelectedLocationId: (id) => set({ selectedLocationId: id }),
}));
