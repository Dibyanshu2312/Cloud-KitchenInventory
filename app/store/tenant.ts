import { create } from "zustand";
import { persist } from "zustand/middleware";

type TenantState = {
  tenantId: string | null;
  tenantIds: string[];
  setTenantId: (id: string | null) => void;
  setTenantIds: (ids: string[]) => void;
  clearTenantContext: () => void;
};

export const useTenantStore = create<TenantState>()(
  persist(
    (set) => ({
      tenantId: null,
      tenantIds: [],
      setTenantId: (id) => set({ tenantId: id }),
      setTenantIds: (ids) =>
        set((state) => ({
          tenantIds: ids,
          tenantId:
            state.tenantId && ids.includes(state.tenantId)
              ? state.tenantId
              : ids[0] ?? null,
        })),
      clearTenantContext: () => set({ tenantId: null, tenantIds: [] }),
    }),
    {
      name: "tenant-store",
    }
  )
);
