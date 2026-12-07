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

    console.info('Administrator seed completed.')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error('Failed to seed administrator:', error)
  process.exitCode = 1
})