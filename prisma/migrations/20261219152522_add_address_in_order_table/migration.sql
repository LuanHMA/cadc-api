/*
  Warnings:

  - Added the required column `district` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `house_number` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `street` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "complement" TEXT,
ADD COLUMN     "district" TEXT NOT NULL,
ADD COLUMN     "house_number" TEXT NOT NULL,
ADD COLUMN     "street" TEXT NOT NULL;
