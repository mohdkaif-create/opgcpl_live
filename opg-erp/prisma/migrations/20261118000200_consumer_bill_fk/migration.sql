-- AddForeignKey
ALTER TABLE "ConsumerBill" ADD CONSTRAINT "ConsumerBill_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "Consumer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
