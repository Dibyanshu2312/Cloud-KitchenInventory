export type ChannelKey = 'zomato' | 'swiggy' | 'direct'

export type Product = {
  id: string
  name: string
  unit: string
  unit_price: number
}

export type Ingredient = {
  product_id: string
  qty: string
  price: number
  unit: string
  product_name?: string
}

export type DishOption = {
  dish_id: string
  dish_name: string
}

export type DishRow = {
  id: string
  name: string
}

export type DishListRow = {
  dish_id: string
  dish_name: string
  cost: number 

  zomato: number | string | null
  swiggy: number | string | null
  direct: number | string | null

  zomato_active: boolean | null
  swiggy_active: boolean | null
  direct_active: boolean | null
}

export type RecipeIngredient = {
  product_id: string
  product_name: string
  unit: string
  quantity_required: number
  unit_price: number
  ingredient_total: number
}

export type ComboSelection = {
  dish_id: string
  quantity: string
}

export type ChannelPrices = Record<ChannelKey, string>

export type ChannelActive = Record<ChannelKey, boolean>