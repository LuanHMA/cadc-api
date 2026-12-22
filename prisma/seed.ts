import 'dotenv/config'
import * as bcrypt from 'bcrypt'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/database/generated/prisma/client.js'

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim()

  if (!value) {
    throw new Error(`The ${name} environment variable is required to run the seed`)
  }

  return value
}

async function seedProducts(prisma: PrismaClient) {
  const products = [
    {
      id: 'TABLE',
      name: 'Mesa',
      stock: 0,
      disponible_stock: 0,
      unit_price: 3,
      promocional_price: null,
    },
    {
      id: 'CHAIR',
      name: 'Cadeira',
      stock: 0,
      disponible_stock: 0,
      unit_price: 3,
      promocional_price: null,
    },
  ] as const

  await prisma.$transaction(async (tx) => {
    for (const product of products) {
      await tx.product.upsert({
        where: { id: product.id },
        update: {},
        create: product,
      })
    }

    const [table, chair] = await Promise.all([
      tx.product.findUniqueOrThrow({ where: { id: 'TABLE' } }),
      tx.product.findUniqueOrThrow({ where: { id: 'CHAIR' } }),
    ])
    const kitStock = Math.min(table.stock, Math.floor(chair.stock / 4))
    const kitDisponibleStock = Math.min(
      table.disponible_stock,
      Math.floor(chair.disponible_stock / 4),
    )

    await tx.product.upsert({
      where: { id: 'KIT' },
      update: {
        stock: kitStock,
        disponible_stock: kitDisponibleStock,
      },
      create: {
        id: 'KIT',
        name: 'Combo 1 mesa e 4 cadeiras',
        stock: kitStock,
        disponible_stock: kitDisponibleStock,
        unit_price: 10,
        promocional_price: null,
      },
    })
  })
}

async function main() {
  const databaseUrl = getRequiredEnv('DATABASE_URL')
  const name = getRequiredEnv('ADMIN_NAME')
  const email = getRequiredEnv('ADMIN_EMAIL')
  const password = getRequiredEnv('ADMIN_PASSWORD')

  if (password.length < 6 || password.length > 255) {
    throw new Error('ADMIN_PASSWORD must contain between 6 and 255 characters')
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  })

  try {
    const password_hash = await bcrypt.hash(password, 10)

    await prisma.user.upsert({
      where: { email },
      update: {},
      create: { name, email, password_hash },
    })

    await seedProducts(prisma)

    console.info('Administrator and products seed completed.')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error('Failed to seed administrator and products:', error)
  process.exitCode = 1
})