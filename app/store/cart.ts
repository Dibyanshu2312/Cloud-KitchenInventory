import { create } from "zustand";
import { persist } from "zustand/middleware";

type CartChannel = "zomato" | "swiggy" | "personal";

export type CartItem = {
	dish_id: string;
	dish_name: string;
	quantity: number;
	selling_price: number;
};

type CartState = {
	items: CartItem[];
	channel: CartChannel;
	setChannel: (channel: CartChannel) => void;
	addItem: (item: Omit<CartItem, "quantity">) => void;
	removeItem: (dishId: string) => void;
	setQuantity: (dishId: string, quantity: number) => void;
	clear: () => void;
};

export const useCartStore = create<CartState>()(
	persist(
		(set) => ({
			items: [],
			channel: "personal",
			setChannel: (channel) => set({ channel }),
			addItem: (item) =>
				set((state) => {
					const existing = state.items.find((entry) => entry.dish_id === item.dish_id);
					if (existing) {
						return {
							items: state.items.map((entry) =>
								entry.dish_id === item.dish_id
									? { ...entry, quantity: entry.quantity + 1 }
									: entry
							),
						};
					}

					return {
						items: [...state.items, { ...item, quantity: 1 }],
					};
				}),
			removeItem: (dishId) =>
				set((state) => ({
					items: state.items.filter((item) => item.dish_id !== dishId),
				})),
			setQuantity: (dishId, quantity) =>
				set((state) => ({
					items:
						quantity <= 0
							? state.items.filter((item) => item.dish_id !== dishId)
							: state.items.map((item) =>
									item.dish_id === dishId ? { ...item, quantity } : item
								),
				})),
			clear: () => set({ items: [] }),
		}),
		{
			name: "cart-store",
		}
	)
);
