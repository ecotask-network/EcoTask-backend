-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "on_chain_task_id" BIGINT;

-- CreateIndex
CREATE UNIQUE INDEX "tasks_on_chain_task_id_key" ON "tasks"("on_chain_task_id");
