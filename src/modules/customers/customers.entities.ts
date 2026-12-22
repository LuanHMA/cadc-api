export interface Customer {
    id: string
    name: string
    phone: string | null
    street: string | null
    house_number: number | null
    complement: string | null
    district: string | null
    created_at: Date
    updated_at: Date
}

export interface CustomerDetails extends Customer {
    active_orders: number
    completed_orders: number
    total_spent: number
}