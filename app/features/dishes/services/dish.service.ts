import { supabase } from '@/lib/supabase/client'

import type {
  Product,
  DishListRow,
  DishOption,
  DishRow,
  RecipeIngredient,
  Ingredient,
  ChannelKey,
  ChannelPrices,
  ChannelActive,
} from '../types/dish.types'

export async function getProducts(
  tenantId: string
): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('id,name,unit,unit_price')
    .eq('tenant_id', tenantId)

  if (error) throw error

  return (
    data?.map((p: { unit_price: any }) => ({
      ...p,
      unit_price: Number(p.unit_price) || 0,
    })) || []
  )
}

export async function getDishList(
  tenantId: string
): Promise<DishListRow[]> {
  const { data, error } = await supabase.rpc(
    'get_dishes',
    {
      p_tenant_id: tenantId,
    }
  )

  if (error) throw error

  const rows = (data || []) as DishListRow[]

  return rows.map((row: DishListRow) => ({
    ...row,
    cost: Number(row.cost) || 0,
    zomato:
      row.zomato === null
        ? null
        : Number(row.zomato),
    swiggy:
      row.swiggy === null
        ? null
        : Number(row.swiggy),
    direct:
      row.direct === null
        ? null
        : Number(row.direct),
    zomato_active:
      row.zomato_active ?? true,
    swiggy_active:
      row.swiggy_active ?? true,
    direct_active:
      row.direct_active ?? true,
  }))
}

export async function getAvailableDishes(
  tenantId: string
): Promise<DishOption[]> {
  const { data, error } = await supabase
    .from('dishes')
    .select('id,name')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) throw error

  return (
    (data as DishRow[] | null)?.map((d) => ({
      dish_id: d.id,
      dish_name: d.name,
    })) || []
  )
}

export async function getDishRecipes(
  dishId: string
): Promise<RecipeIngredient[]> {
  const { data, error } = await supabase.rpc(
    'get_dish_recipes',
    {
      p_dish_id: dishId,
    }
  )

  if (error) throw error

  return (data || []) as RecipeIngredient[]
}

export async function clearDishDraft(
  tenantId: string
) {
  await supabase
    .from('dishes_drafts')
    .delete()
    .eq('tenant_id', tenantId)
}

type SaveDishParams = {
  tenantId: string
  editingDish: DishListRow | null
  dishName: string
  ingredients: Ingredient[]
  prices: ChannelPrices
  channelActive: ChannelActive
}

export async function saveDish({
  tenantId,
  editingDish,
  dishName,
  ingredients,
  prices,
  channelActive,
}: SaveDishParams) {
  let dishId = editingDish?.dish_id

  if (!dishId) {
    const { data: dish, error } =
      await supabase.rpc('create_dish', {
        p_tenant_id: tenantId,
        p_name: dishName,
      })

    if (error) throw error

    dishId = dish?.[0]?.id
  } else {
    const { error } = await supabase
      .from('dishes')
      .update({
        name: dishName,
      })
      .eq('id', dishId)
      .eq('tenant_id', tenantId)

    if (error) throw error

    await supabase
      .from('recipes')
      .delete()
      .eq('dish_id', dishId)
  }

  if (!dishId) {
    throw new Error(
      'Failed to resolve dish id'
    )
  }

  for (const ing of ingredients) {
    if (!ing.product_id || !ing.qty)
      continue

    await supabase.rpc(
      'upsert_recipe',
      {
        p_dish_id: dishId,
        p_product_id: ing.product_id,
        p_quantity_required:
          Number(ing.qty),
      }
    )
  }

  for (const channel of [
    'zomato',
    'swiggy',
    'direct',
  ] as ChannelKey[]) {
    const rawPrice =
      prices[channel].trim()

    const parsedPrice =
      rawPrice === ''
        ? null
        : Number(rawPrice)

    if (
      rawPrice !== '' &&
      Number.isNaN(parsedPrice)
    ) {
      throw new Error(
        `Invalid price for ${channel}`
      )
    }

    await supabase.rpc(
      'upsert_price',
      {
        p_dish_id: dishId,
        p_channel: channel,
        p_selling_price:
          parsedPrice,
      }
    )

    await supabase.rpc(
      'set_dish_channel_active',
      {
        p_dish_id: dishId,
        p_channel: channel,
        p_is_active:
          channelActive[channel],
      }
    )
  }

  return dishId
}