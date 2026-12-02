export type DashboardActionOrder = {
    id: string
    customer_name: string
    delivery_date: Date
    pickup_date: Date
}

export type DashboardData = {
    period: {
        month: number
        year: number
    }
    summary: {
        deliveries: number
        pending_pickups: number
        overdue_pickups: number
        active_orders: number
        revenue: number
    }
    deliveries: DashboardActionOrder[]
    pending_pickups: DashboardActionOrder[]
    low_stock: Array<{
        id: "TABLE" | "CHAIR" | "KIT"
        name: string
        available: number
    }>
}
