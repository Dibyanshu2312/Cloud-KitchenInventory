import { create } from "zustand";
import { persist } from "zustand/middleware";

type TenantState = {
  // 🔥 Current active tenant
  tenantId: string | null;

  // 🔥 All tenant ids of user
  tenantIds: string[];

  // 🔥 Set current tenant
  setTenantId: (id: string | null) => void;

  // 🔥 Set all tenant ids (auto-select logic included)
  setTenantIds: (ids: string[]) => void;

  // 🔥 Clear everything (on logout)
  clearTenantContext: () => void;
};

export const useTenantStore = create<TenantState>()(
  persist(
    (set, get) => ({
      tenantId: null,
      tenantIds: [],

      // ✅ Set active tenant
      setTenantId: (id) => {
        set({ tenantId: id });
      },

      // ✅ Set tenant list + auto select valid tenant
      setTenantIds: (ids) => {
        const current = get().tenantId;

        set({
          tenantIds: ids,
          tenantId:
            current && ids.includes(current)
              ? current // keep existing if valid
              : ids.length > 0
              ? ids[0] // fallback to first tenant
              : null,
        });
      },

      // ✅ Clear on logout
      clearTenantContext: () => {
        set({
          tenantId: null,
          tenantIds: [],
        });
      },
    }),
    {
      name: "tenant-store", // 🔥 persisted key
    }
  )
);