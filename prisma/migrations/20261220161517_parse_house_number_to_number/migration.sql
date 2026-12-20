/*
  Warnings:

  - The `house_number` column on the `Customer` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `house_number` column on the `Order` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "Customer" DROP COLUMN "house_number",
ADD COLUMN     "house_number" INTEGER;

-- AlterTable
ALTER TABLE "Order" DROP COLUMN "house_number",
ADD COLUMN     "house_number" INTEGER;
