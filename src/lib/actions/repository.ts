import { db } from "@/lib/db";
import type { ActionRepository, ActionStatus, StoredAction } from "./engine";

export const prismaActionRepository: ActionRepository = {
  async create(input) {
    return db.pendingAction.create({ data: input }) as Promise<StoredAction>;
  },
  async get(id) {
    return db.pendingAction.findUnique({ where: { id } }) as Promise<StoredAction | null>;
  },
  async replaceArguments(id, expected, argumentsJson) {
    const result = await db.pendingAction.updateMany({ where: { id, status: expected }, data: { arguments: argumentsJson } });
    return result.count === 1;
  },
  async transition(id, from: ActionStatus, to: ActionStatus, details) {
    const result = await db.pendingAction.updateMany({ where: { id, status: from }, data: { status: to, ...details } });
    return result.count === 1;
  },
};
